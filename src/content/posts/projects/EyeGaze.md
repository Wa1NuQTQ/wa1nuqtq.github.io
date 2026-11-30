---
title: "EyeGaze: 单眼遮挡下的注视方向估计"
published: 2026-11-19
description: "EyeGaze 从普通 RGB 照片或视频中估计每只可见眼睛的三维注视方向。单眼被遮挡时，EyeGaze 可以记录另一只眼的注视变化，为大规模斜视筛查提供量化的眼动数据。"
tags: [眼动估计]
---

EyeGaze 从普通 RGB 照片或视频中估计每只可见眼睛的三维注视方向。单眼被遮挡时，EyeGaze 可以记录另一只眼的注视变化，为大规模斜视筛查提供量化的眼动数据。

<nav class="project-resource-links no-heti" aria-label="EyeGaze 相关论文和源码">
  <a href="https://ai.nejm.org/doi/10.1056/AIoa2401205" target="_blank" rel="noopener noreferrer" aria-label="斜视测量论文（NEJM AI）" title="斜视测量论文（NEJM AI）">
    <span class="eyegaze-journal eyegaze-nejm" aria-hidden="true"><strong>NEJM<br>AI</strong></span>
  </a>
  <a href="https://jamanetwork.com/journals/jamaophthalmology/fullarticle/2854458" target="_blank" rel="noopener noreferrer" aria-label="上睑下垂评估论文（JAMA Ophthalmology）" title="上睑下垂评估论文（JAMA Ophthalmology）">
    <span class="eyegaze-journal eyegaze-jama" aria-hidden="true"><strong>JAMA</strong><small>Ophthalmology</small></span>
  </a>
  <a href="https://github.com/Wa1NuQTQ/EyeGaze" target="_blank" rel="noopener noreferrer" aria-label="EyeGaze GitHub 源码" title="EyeGaze GitHub 源码">
    <img class="project-github-mark" src="/images/github-mark.svg" width="40" height="40" alt="">
  </a>
</nav>

## 输入图片

我们在 NASA 宇航员 Eileen Collins 的公开肖像上合成了一只手盖住她的右眼。全文按人物自身区分左右。 [NASA 原始肖像](https://www.nasa.gov/image-detail/amf-s99-00858/)

![NASA 宇航员 Eileen Collins](/images/EyeGaze/single-eye-occlusion.jpg)

## 人脸定位与眼部裁剪

从这张单眼被遮挡的照片出发，我们需要提取两类信息。一组对于遮挡稳定的人脸关键点用于拟合 FLAME 人脸并估计头部位姿，两张眼部裁剪图用于后续提取更精细的眼部关键点。

在早期测试中，当手遮住一部分脸时，我们自己训练的人脸关键点检测器预测的被遮挡部分会出现较大误差，这类误差会使得拟合出的 FLAME 人脸形状异常或者旋转异常，进而影响注视方向的估计。

经过大量的测试和比较，我们发现 MediaPipe 在脸部存在遮挡时给出的关键点十分稳定，因此我们用它提取人脸关键点。 [MediaPipe Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker)

![自训练检测器关键点输出](/images/EyeGaze/occluded-custom-face.jpg)

![MediaPipe 关键点输出](/images/EyeGaze/occluded-mediapipe.jpg)

我们根据每只眼的关键点确定眼部轮廓的包围框，以包围框中心为裁剪中心，从原图中分别裁出两块正方形眼部区域。但此时 MediaPipe 仍会为被遮挡的眼睛输出关键点，因此这一步保留双眼的裁剪结果，留到后续步骤判断遮挡。

![双眼裁剪图，左侧是被遮挡的右眼，右侧是可见的左眼](/images/EyeGaze/occluded-eye-crops.jpg)

## 大角度偏转时的虹膜定位

有了单眼裁剪图，下一步要找到能约束眼球拟合的虹膜关键点。在眼球大幅偏转时，虹膜靠近眼角，可见边缘只剩一小段，因此完整的预估整个虹膜的关键点十分有挑战。在下面的样本中，MediaPipe 预测的虹膜点明显偏离了可见边缘，用这些点拟合眼球会严重降低注视方向的估计精度。

![大角度偏转时 MediaPipe 的虹膜关键点偏离了可见边缘](/images/EyeGaze/mediapipe-extreme-gaze-eye.png)

为此，我们用自训练的单眼模型在裁剪图上预测 **19 个虹膜点**和 **24 个眼睑点**，他对于虹膜靠近眼角的样本效果十分出色。在下面样本的对比中，MediaPipe 有一个虹膜边缘点落到靠近眼白的位置，自训练的模型输出的点更贴近可见的虹膜边界。 [原论文图](https://journals.plos.org/plosone/article/figure?id=10.1371/journal.pone.0249137.g001) · [CC BY 许可](https://creativecommons.org/licenses/by/4.0/)

![公开侧视照片的右眼，依次为裁剪图、MediaPipe 和 自训练模型，黄点标记眼睑，粉点标记虹膜](/images/EyeGaze/side-gaze-landmark-comparison.png)

## 用虹膜热图判断遮挡

自训练的单眼模型先为每个关键点预测一张热图，再从热图中解码出坐标。但即使裁剪图里只有手指，也能从热图的微弱响应中取到一个峰值位置来得到关键点。因此，我们在解码前检查虹膜热图的响应强度，如果小于某个阈值便会被判定为遮挡，经过大量测试我们选择了一个最优的阈值 0.4。

![被遮挡的右眼只有微弱响应，可见的左眼呈现清晰的环状响应](/images/EyeGaze/occluded-iris-heatmaps.png)

## FLAME 拟合与注视方向

经过之前的步骤，我们得到了整张脸的二维关键点和可见眼的虹膜点。注视方向同时受头部朝向和眼球转动影响，因此我们需要先估计头部位姿，再估计眼球旋转来得到注视方向。

我们先用人脸关键点来拟合 FLAME 人脸模型的形状、表情参数，然后再逐帧拟合头部位姿参数得到照片中人脸的头部位姿。 [FLAME 模型](https://flame.is.tue.mpg.de/)

固定头部位姿后，只拟合可见眼。我们通过调整眼球的水平角和俯仰角，使模型虹膜圆环在原图上的投影贴合检测到的虹膜关键点。

![拟合后的 FLAME 脸部和双眼球网格](/images/EyeGaze/occluded-flame-mesh.png)

最后根据估计出来的眼球旋转和头部位姿就可以成功估计出来注视方向了。

![左右眼裁剪图和注视方向估计](/images/EyeGaze/occluded-eye-gaze.png)

## 应用

斜视评估中的遮盖试验会遮挡一只眼，观察另一只眼的运动。EyeGaze 可以从这类视频中自动提取可见眼的注视方向变化，为后续依据预设规则开展大规模筛查提供眼动数据。

<style>
.eyegaze-journal {
  display: grid;
  place-content: center;
  justify-items: center;
  width: 52px;
  height: 42px;
  border-radius: 7px;
  color: #fff;
  text-align: center;
  line-height: 1;
}

.eyegaze-journal strong {
  font: bold 13px/1 Georgia, serif;
}

.eyegaze-nejm {
  background: #8a2835;
}

.eyegaze-jama {
  background: #245976;
}

.eyegaze-jama small {
  font: 6.5px/1.45 "Segoe UI", sans-serif;
}
</style>
