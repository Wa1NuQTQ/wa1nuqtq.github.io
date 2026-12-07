---
title: "基于FLAME人脸重建的双眼眼动估计"
published: 2026-11-19
description: "面向单目视频中的双眼眼动估计，利用人脸关键点拟合FLAME模型以估计头部姿态，再根据可见虹膜的轮廓拟合眼球转角，得到头部与相机坐标系下的眼球朝向。"
tags: [斜视, 眼动估计]
---

<nav class="project-resource-links eyegaze-resources no-heti" aria-label="EyeGaze相关论文和源码">
  <a href="https://ai.nejm.org/doi/10.1056/AIoa2401205" target="_blank" rel="noopener noreferrer" aria-label="斜视测量论文（NEJM AI）" title="斜视测量论文（NEJM AI）">
    <span class="eyegaze-journal eyegaze-nejm" aria-hidden="true"><strong>NEJM<br>AI</strong></span>
    <span>斜视测量</span>
  </a>
  <a href="https://jamanetwork.com/journals/jamaophthalmology/fullarticle/2854458" target="_blank" rel="noopener noreferrer" aria-label="上睑下垂评估论文（JAMA Ophthalmology）" title="上睑下垂评估论文（JAMA Ophthalmology）">
    <span class="eyegaze-journal eyegaze-jama" aria-hidden="true"><strong>JAMA</strong><small>Ophthalmology</small></span>
    <span>上睑下垂评估</span>
  </a>
  <a href="https://github.com/Wa1NuQTQ/EyeGaze" target="_blank" rel="noopener noreferrer" aria-label="EyeGaze GitHub源码" title="EyeGaze GitHub源码">
    <img class="project-github-mark" src="/images/github-mark.svg" width="40" height="40" alt="">
    <span>项目源码</span>
  </a>
</nav>

做这个项目的一个目标是进行大规模的斜视筛查。拍摄时，受试者看着一个固定目标，检查者交替遮住左右眼。遮板刚遮住一边眼睛，另一边眼睛是否发生了转动？往哪边转，转了多少？这些信息有助于判断是否有斜视，以及斜视的种类和程度。

我们想把这段转动记录下来，再根据临床经验设定判断规则。为此，我们先重建人脸，再用可见的虹膜估计每只眼的朝向。

> 做大范围的斜视筛查，比如一个学校、一个县，我们在意三件事。
> - **处理速度。** 每帧多花几毫秒，积累到几万段视频就是很长的时间。
> - **遮盖时的头姿。** 挡住一只眼后，如果估出的头部朝向也跟着变，另一只眼的角度就会算偏。
> - **每只眼的可见性。** 要知道遮板换侧时哪只眼在转，得先判断这一侧的虹膜是否被遮挡。

## 算法设计

### 为什么要同时重建人脸和眼球？

如果只想知道眼睛往哪边转，把眼睛裁出来看似就够了。可受试者稍微转一下头，虹膜在画面里也会移动。要分清其中有多少是眼球自己转的，我们需要同时估计头部和眼球的旋转，所以需要先重建人脸，再重建眼球。

### 遮住半边脸时，怎样估计头部朝向？

早期测试时，手或挡板挡住半边脸，我们自己训练的人脸关键点检测器有时会把遮挡处的点估偏，连拟合出来的头部朝向都会跟着变。这样一来，即使另一侧的虹膜找得很准，算出的眼位也会受影响。

我们在一张NASA公开肖像上合成了单眼遮挡，让两个模型处理同一张图。中间是我们自己训练的模型，被手挡住的眼周点挤成了窄窄一条。右边的MediaPipe仍推断出一圈眼周点。[NASA原始肖像](https://www.nasa.gov/image-detail/amf-s99-00858/)

![从左到右依次为原图、自训练模型与MediaPipe的结果](/images/EyeGaze/face-occlusion-comparison.webp)

在我们测试的遮盖录像里，MediaPipe对鼻部、眼角等位置的估计更稳定，所以我们用它来检测人脸关键点。

![黄色为拟合头姿的17个关键点](/images/EyeGaze/occluded-face-fit.webp)

### 画面里有其他人时，怎样跟住受试者？

视频里有时也会拍到其他人，关键点检测器就可能跟到另一张脸上。开始时，我们选最靠近画面中心的人脸框。之后用上一次选中的框作为参照，选中心离它最近的框，再在这块区域内跟踪关键点。

下图中，后方那张脸的检测分数更高，算法根据位置选中了靠近画面中心的受试者。后续两人仍然同框，但绿色框跟着受试者移动。

![双人同框时先按画面中心选脸，再按上一次位置跟踪](/images/EyeGaze/two-person-tracking.webp)

### 如何从关键点得到重建的人脸和眼球？

我们先用眼角和鼻部等关键点估计头部朝向，再调整脸型和表情，让FLAME人脸上对应的点经过弱透视投影后，尽量贴近图像中检测到的点。脸型和表情系数分别控制一组网格形变，两组形变加到模板上，就得到这个人的三维人脸。[FLAME项目](https://flame.is.tue.mpg.de/)

每只眼球也有一组网格顶点，它们的位置随脸型和表情系数变化。我们从形变后的顶点拟合球心，再把顶点到球心的平均距离作为半径。

<div class="eyegaze-pair">

![拟合后的FLAME人脸](/images/EyeGaze/flow/flame-face.webp)

![在脸上定位双眼](/images/EyeGaze/flow/flame-iris.webp)

</div>

固定头姿后，我们把虹膜边缘看作一个圆环,把虹膜圆环投回原图，让它尽量贴近检测到的19个点。每只眼只需求水平和俯仰两个转角，每次更新解一个2×2的方程组就够了，这样就得到眼球相对头部的朝向了。

<div class="eyegaze-pair eyegaze-eyes">

![检测到的虹膜轮廓](/images/EyeGaze/flow/iris-landmarks.webp)

![转动后的模型眼球](/images/EyeGaze/flow/iris-globes.webp)

</div>


### 完整流程图

<div id="eyegaze-flow">

```mermaid
---
config:
  flowchart:
    wrappingWidth: 105
    diagramPadding: 4
    rankSpacing: 20
    nodeSpacing: 20
---
flowchart TD
    input@{ img: "/images/EyeGaze/flow/input.webp", label: "输入", h: 100, constraint: "on" }
    box@{ img: "/images/EyeGaze/flow/face-box.webp", label: "人脸框", h: 100, constraint: "on" }
    face@{ img: "/images/EyeGaze/flow/face-landmarks.webp", label: "人脸关键点", h: 100, constraint: "on" }
    eyes@{ img: "/images/EyeGaze/flow/eye-crops.webp", label: "眼部裁图", w: 130, constraint: "on" }
    iris@{ img: "/images/EyeGaze/flow/iris-landmarks.webp", label: "虹膜关键点", w: 130, constraint: "on" }
    model@{ img: "/images/EyeGaze/flow/flame-face.webp", label: "FLAME人脸", h: 100, constraint: "on" }
    globeIris@{ img: "/images/EyeGaze/flow/iris-globes.webp", label: "眼球与虹膜", w: 130, constraint: "on" }
    modelIris@{ img: "/images/EyeGaze/flow/flame-iris.webp", label: "人脸与眼球", h: 100, constraint: "on" }
    angles@{ img: "/images/EyeGaze/flow/gaze-angles.webp", label: "眼位角度", w: 130, constraint: "on" }
    overlay@{ img: "/images/EyeGaze/flow/gaze-overlay.webp", label: "双眼注视方向", w: 130, constraint: "on" }

    input --> box
    box --> face
    face -->|裁剪| eyes
    eyes -->|筛选可见眼| iris
    face -->|拟合人脸| model
    model -->|标定眼球| globeIris
    iris -->|拟合转角| globeIris
    model --> modelIris
    globeIris --> modelIris
    modelIris --> angles
    modelIris --> overlay
```
</div>

### 示例结果
<figure id="eyegaze-demo">
  <video aria-label="交替遮盖原片与估计眼位同步对照" controls playsinline preload="metadata" width="1448" height="880" poster="/images/EyeGaze/comparison-poster.jpg" style="display:block;width:100%;height:auto">
    <source src="/videos/EyeGaze/comparison.mp4" type="video/mp4">
    <a href="/videos/EyeGaze/comparison.mp4">打开同步对照视频</a>
  </video>
  <figcaption>左为原片，右为同一时刻的眼位</figcaption>
</figure>

## 工作成果

从手机视频重建眼部，再用三维模型做定量测量，是我们两篇论文共同的算法基础。在发表于*NEJM AI*的斜视研究中，我们根据遮盖试验中双眼的运动估计斜视度，并与三棱镜交替遮盖测量结果作对照。在发表于*JAMA Ophthalmology*的上睑下垂研究中，我们测量上睑缘到角膜映光点的距离，并评估提上睑肌功能。[斜视测量论文](https://ai.nejm.org/doi/10.1056/AIoa2401205) · [上睑下垂评估论文](https://jamanetwork.com/journals/jamaophthalmology/fullarticle/2854458)

我们也用这套方法在凤庆和其他多个偏远地区的学校开展了大规模斜视筛查。

<div class="eyegaze-divider" role="separator" aria-label="探索">探索</div>

## 遮板上怎么也有一圈虹膜点？

我们的眼部模型沿用FAN（Face Alignment Network）的沙漏结构。浅层从眼部图像中提取明暗变化和边缘，更深的层把这些线索组合成轮廓特征。模型据此为虹膜边缘上的19个点各输出一张热图，我们在每张图上取峰值附近的加权中心，得到对应点的位置。[FAN作者的开源实现](https://github.com/1adrianb/face-alignment/blob/608505febb47082eb83c2e54254294b3044d976f/face_alignment/models/fan.py#L57-L152)

但是有时候我们的模型会在挡板上输出虹膜点，这非常奇怪。

![黄点是模型在遮板上误检的虹膜点](/images/EyeGaze/occluded-iris-prediction.png)

仔细看被遮住的左眼，深色遮板和皮肤交界的地方有一道向下弯的边，很像虹膜的下缘。模型会不会认出了这段弧线？我们取了13幅遮盖画面，保留边缘两侧的明暗过渡，只把弧线拉直。结果，13幅图的热图得分都降了下来。

![相同明暗过渡下，弧边与直边的虹膜热图](/images/EyeGaze/curvature-heatmaps.webp)

这让我们怀疑，模型定位虹膜下缘时，很依赖这种深色弧边。遮板下缘有相似的轮廓，也能在多张热图上引起较强响应。整只眼的得分取19张热图峰值的中位数，一旦多数点都误认了这段边缘，得分就可能超过阈值。

最后我们把阈值定在**0.65**，既减少遮挡时的误检，也尽量保留大角度注视时仍然可见的虹膜。未来，我们可以单独训练一个二分类网络，让它看整张眼部裁图，判断这只眼的虹膜是否清楚到足以估计眼位。

## 拟合放在CPU还是GPU上？

一开始，人脸和虹膜的关键点检测都在GPU上跑，我们也顺手把后面的FLAME人脸拟合和眼球转角拟合放到了GPU上。跑完整段视频才发现，光是拟合就花了很长时间。我们起初怀疑优化器没选好，或是迭代次数太多，于是保留同一套拟合方法，只换设备做对照。

我们用同一段视频的全部1400帧做比较。先取好关键点，再分别测人脸和双眼两个拟合阶段。测双眼时，单线程CPU和RTX3090用相同的人脸拟合结果，只对可见眼求转角。每个阶段都用总耗时除以1400，遮挡帧也算在内。预热一轮后，取四轮结果的中位数。

| 拟合阶段 | 单线程CPU（ms/帧） | RTX3090（ms/帧） |
| --- | ---: | ---: |
| 人脸 | 1.89 | 5.86 |
| 双眼 | 2.44 | 8.61 |
| 合计（两阶段相加估算） | 约4.3 | 约14.5 |

GPU慢在哪里？我们先试着提前把虹膜点放进显存，单眼拟合几乎没有变快。再看单眼的一次拟合，每步只用19个虹膜点求两个转角，却需要启动多个GPU内核，还要等上一步算完才能重新投影。这些小计算逐个执行时，启动和等待就占去了不少时间。[PyTorch对线性求解同步的说明](https://docs.pytorch.org/docs/2.7/generated/torch.linalg.solve.html)

如果我们把视频整体或者分成几块用GPU处理，GPU确实能更快地解出一批方程。但视频中当前帧的拟合会用到上一有效帧的结果，所以目前我们让GPU检测关键点，CPU拟合人脸和眼球。

## 拟合这些参数，用哪种优化器？

我比较熟悉Adam，所以一开始就直接用它来拟合人脸参数，跑起来才发现速度很慢。我当时想，同样是让模型上的点贴近图像里的关键点，换一种优化器，能不能少迭代几步？

我们选取了五种方法从相同的初值出发，使用相同的Huber损失和正则项。我们先用高斯–牛顿和Levenberg–Marquardt（LM）求出参考损失。每种方法只要走完从初始损失到参考损失这段降幅的99%，就停止迭代。

| 求解方法 | 步数 | 耗时(ms) | 误差(px) |
| --- | ---: | ---: | ---: |
| 加权高斯–牛顿 | 2 | 3.58 | 2.05 |
| LM | 2 | 3.64 | 2.06 |
| 阻尼牛顿 | 3 | 45.26 | 2.04 |
| Adam | 54.5 | 48.72 | 2.11 |
| L-BFGS | 41.5 | 73.57 | 2.12 |

五种方法最后的误差都在2像素左右，但Adam迭代了约55步，加权高斯–牛顿只用了2步。为什么步数会差这么多？拿眼角来说，头转一点会让它在图像上移动，改一点脸型也会移动同一个点。Adam根据当前和过去的梯度为各个参数调节步长，高斯–牛顿则利用每个关键点对各个参数的导数，一起算出头该转多少、脸型该改多少。我们试着去掉方程中描述参数相互影响的交叉项，第一步完成的损失降幅就从96.9%降到59.3%。原本两步就能拟合好的12幅图，这时各要18到62步。

两步能拟合好，也和起点有关。我们已经用眼角和鼻部估过头姿，把这个初值故意偏转30°，高斯–牛顿和LM就都从两步变成了三步。相比之下，Adam和L-BFGS要经过更多次更新才达到相近的误差。阻尼牛顿也只用了三步，但约86%的时间花在计算二阶导数上。

对已经粗略对齐的人脸，加权高斯–牛顿用很少的迭代就能让模型贴近检测点，所以我们保留了这种方法。

<style>
.eyegaze-divider {
  display: flex;
  align-items: center;
  gap: 1em;
  margin-block: 2.5rem;
}

.eyegaze-divider::before,
.eyegaze-divider::after {
  content: "";
  flex: 1;
  border-top: 1px solid currentColor;
  opacity: 0.35;
}

.eyegaze-resources a {
  width: auto;
  min-width: 4.5rem;
  height: auto;
  grid-template-rows: 42px auto;
  gap: 0.3rem;
  padding: 0.3rem;
  font-size: 0.875rem;
}

.eyegaze-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(0.5rem, 2vw, 1rem);
  margin-block: 1.5rem;
}

.heti .eyegaze-pair > figure {
  margin: 0;
}

.eyegaze-pair img {
  width: 100%;
  height: clamp(8rem, 28vw, 15rem);
  object-fit: contain;
}

.eyegaze-eyes img {
  height: auto;
  aspect-ratio: 2.1;
}

#eyegaze-flow pre.mermaid {
  padding: 0;
  border: 0;
}

#eyegaze-demo {
  scroll-margin-top: 5rem;
}

article:has(#eyegaze-demo) {
  text-autospace: no-autospace;
}

article:has(#eyegaze-demo) table {
  display: table;
  width: 100%;
  table-layout: auto;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 480px) {
  article:has(#eyegaze-demo) :is(th, td) {
    padding-inline: 0.25rem;
  }
}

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
