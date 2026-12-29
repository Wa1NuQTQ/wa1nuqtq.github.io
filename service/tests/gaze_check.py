"""Check the service overlay without loading model weights or a video."""

from types import SimpleNamespace
from unittest import TestCase

import numpy as np

from service.inference import mark_gaze


class GazeOverlay(TestCase):
    def setUp(self):
        self.image = np.zeros((180, 320, 3), dtype=np.uint8)
        self.frame = SimpleNamespace(eye_bounds=(40, 35, 260, 135), eyes=[])

    def paint(self, right, left=None):
        self.frame.eyes = [SimpleNamespace(name="right", arrow=right),
                           SimpleNamespace(name="left", arrow=left)]
        return mark_gaze(self.image, self.frame, stroke=3)

    def test_subject_sides_and_projected_endpoints(self):
        self.assertTrue(self.paint(((80, 70), (138, 70)), ((180, 95), (180, 54))))
        for x, y in [(80, 70), (137, 70)]:
            self.assertEqual(tuple(self.image[y, x]), (65, 150, 255))
        for x, y in [(180, 95), (180, 55)]:
            self.assertEqual(tuple(self.image[y, x]), (255, 205, 50))
        self.assertFalse(self.image[:42].any())
        self.assertFalse(self.image[:, 196:].any())

    def test_missing_projection_or_face_leaves_the_frame_alone(self):
        self.assertFalse(self.paint(None))
        self.assertFalse(self.paint(((82, 70), (float("nan"), 95)), ((20, 23), (112, 97))))
        self.frame.eye_bounds = None
        self.assertFalse(self.paint(((85, 60), (120, 60))))
        self.assertFalse(self.image.any())

    def test_only_the_visible_eye_and_no_artificial_arrow(self):
        self.assertTrue(self.paint(None, ((205, 88), (206, 87))))
        self.assertEqual(tuple(self.image[88, 205]), (255, 205, 50))
        self.image[80:97, 197:214] = 0
        self.assertFalse(self.image.any())
