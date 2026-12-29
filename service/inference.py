"""Report phase transitions around the projects' own inference entry points."""

import math
import subprocess
import sys
from fractions import Fraction
from pathlib import Path
from statistics import median


def report(stage):
    print("walnut:" + stage, flush=True)


def observe(obj, name, stage):
    """Emit one status when the existing pipeline enters a step."""
    method = getattr(obj, name, None)
    if callable(method):
        def enter(*args, **kwargs):
            report(stage)
            return method(*args, **kwargs)
        setattr(obj, name, enter)


def mark_gaze(image, frame, stroke):
    """Draw EyeGaze's projected endpoints at a readable video resolution."""
    import cv2

    if frame.eye_bounds is None:
        return False
    left, top, right, bottom = frame.eye_bounds
    height, width = image.shape[:2]
    marked = False
    for eye in frame.eyes:
        if eye.arrow is None:
            continue
        (x, y), tip = eye.arrow
        if not (left <= x < right and top <= y < bottom) or not all(map(math.isfinite, tip)):
            continue
        origin = round(x), round(y)
        if not (0 <= origin[0] < width and 0 <= origin[1] < height):
            continue
        end = tuple(round(v) for v in tip)
        distance = math.dist(origin, end)
        color = (65, 150, 255) if eye.name == "right" else (255, 205, 50)
        # A fine keyline keeps both colours visible against bright skin or
        # glasses. Never extend a short vector or fill gaps between estimates.
        for border, ink in ((max(1, stroke // 4), (47, 33, 22)), (0, color)):
            if distance >= 2 * stroke:
                cv2.arrowedLine(image, origin, end, ink, stroke + 2 * border,
                                cv2.LINE_AA, tipLength=min(0.38, 4.5 * stroke / distance))
            cv2.circle(image, origin, round(1.48 * stroke) + border, ink, -1, cv2.LINE_AA)
        marked = True
    return marked


def eyes(video, output):
    import cv2
    from src.Video import Video
    from src.reconstruction import Reconstruction

    app = Reconstruction()
    for name, stage in (("face_detector", "tracking"), ("eye_detector", "eyes"),
                        ("face_fitter", "pose"), ("eye_fitter", "angles")):
        observe(app, name, stage)
    result = app(video)
    if not any(eye.arrow is not None for frame in result.frames.values() for eye in frame.eyes):
        raise ValueError("No visible gaze")

    # Project straight onto each input frame. Keep the original timing, including
    # blinks. No target selection, baseline, review sheets or frame table.
    report("drawing")
    with Video(result.source) as source:
        size = tuple(int(source.capture.get(prop)) for prop in
                     (cv2.CAP_PROP_FRAME_WIDTH, cv2.CAP_PROP_FRAME_HEIGHT))
        # Use a single stroke for the whole clip so head motion doesn't
        # cause the annotation to flicker. Limit it for small, distant eyes.
        widths = [f.eye_bounds[2] - f.eye_bounds[0] for f in result.frames.values()
                  if f.eye_bounds is not None]
        if not widths:
            raise ValueError("No visible gaze")
        stroke = max(2, round(min(min(size) / 145, median(widths) / 82)))
        # Encode annotated BGR frames directly. A lossy intermediate MP4
        # adds ringing around the thin arrows and doubles the disk traffic.
        command = [
            "/usr/bin/ffmpeg", "-v", "error", "-nostdin", "-f", "rawvideo",
            "-pixel_format", "bgr24", "-video_size", f"{size[0]}x{size[1]}",
            "-framerate", str(Fraction(result.fps).limit_denominator(100000)),
            "-i", "pipe:0", "-an", "-filter_threads", "2", "-threads", "2",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "17",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-fs", "256M", output,
        ]
        env = {"PATH": "/usr/bin:/bin", "LD_LIBRARY_PATH": "/usr/lib/x86_64-linux-gnu"}
        written = 0
        marked = False
        with subprocess.Popen(command, env=env, stdin=subprocess.PIPE) as encoder:
            for index, _, image in source:
                marked |= mark_gaze(image, result.frames[index], stroke)
                encoder.stdin.write(image)
                written += 1
        if encoder.returncode or written != len(result.frames):
            raise OSError("Incomplete gaze overlay")
        if not marked:
            raise ValueError("No visible gaze")


def face(checkpoint, output, *photos):
    from src.inference import Inference

    app = Inference(checkpoint)
    observe(app.cropper, "crops", "crops")
    observe(app, "priors", "views")
    app.model.register_forward_pre_hook(lambda *_: report("mesh"))
    result = app(photos)
    report("texture")
    app.save_mesh(Path(output), *result)


if __name__ == "__main__":
    # The server sets cwd to the sibling project, never the upload directory.
    sys.path.insert(0, str(Path.cwd()))
    {"eyegaze": eyes, "swiftcap": face}[sys.argv[1]](*sys.argv[2:])
