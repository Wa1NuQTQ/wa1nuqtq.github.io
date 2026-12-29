// The portfolio only imports public, rendered clips. Keep the workbenches,
// models, account and task APIs on the separate service origin.
import eyesVideo from '../../service/src/media/gaze-hd.mp4?url'
import eyesPoster from '../../service/src/media/gaze-hd.webp?url'
import headVideo from '../../service/src/media/juniper-turntable.mp4?url'
import headPoster from '../../service/src/media/juniper-turntable.webp?url'
import faceVideo from '../../service/src/media/swift-turntable.mp4?url'
import facePoster from '../../service/src/media/swift-turntable.webp?url'

export const demos = [
  {
    id: 'onecap',
    name: 'OneCap',
    title: '单图头模重建',
    geometry: '白模',
    path: '/',
    video: headVideo,
    poster: headPoster,
  },
  {
    id: 'swiftcap',
    name: 'SwiftCap',
    title: '多视角人脸重建',
    geometry: '网格',
    path: '/swiftcap/',
    video: faceVideo,
    poster: facePoster,
  },
  {
    id: 'eyegaze',
    name: 'EyeGaze',
    title: '双眼视线估计',
    path: '/eyegaze/',
    video: eyesVideo,
    poster: eyesPoster,
  },
] as const
