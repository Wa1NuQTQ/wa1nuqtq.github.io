"""Report phase transitions around the projects' own inference entry points."""

import subprocess
import sys
from fractions import Fraction
from pathlib import Path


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


def eyes(video, output):
    import cv2
    from review.output import GazeRenderer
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
    renderer = GazeRenderer()
    with Video(result.source) as source:
        size = tuple(int(source.capture.get(prop)) for prop in
                     (cv2.CAP_PROP_FRAME_WIDTH, cv2.CAP_PROP_FRAME_HEIGHT))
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
                frame = result.frames[index]
                if frame.eye_bounds is not None and (marked or any(eye.arrow is not None for eye in frame.eyes)):
                    # The renderer skips projected points outside the eye crop.
                    # Verify a real mark before counting the video as delivered.
                    before = None if marked else image.copy()
                    renderer.drawEyeArrows(image, frame, 1, frame.eye_bounds[:2])
                    if before is not None:
                        marked = cv2.norm(before, image, cv2.NORM_INF) > 0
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
