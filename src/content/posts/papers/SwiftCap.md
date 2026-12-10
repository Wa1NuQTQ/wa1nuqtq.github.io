---
title: "多视角图像快速生成可重光照的人脸资产"
published: 2026-11-23
description: "从日常拍摄的多视角照片中重建三维人脸，重建结果可在不同光照下重新渲染，用作个人数字人的面部资产。"
tags: [人脸重建, 数字人]
toc: true
---

<nav class="project-resource-links swiftcap-resources no-heti" aria-label="SwiftCap项目源码">
  <a href="https://github.com/Wa1NuQTQ/SwiftCap" target="_blank" rel="noopener noreferrer" aria-label="SwiftCap GitHub源码" title="SwiftCap GitHub源码">
    <img class="project-github-mark" src="/images/github-mark.svg" width="40" height="40" alt="">
    <span>项目源码</span>
  </a>
</nav>

我们想从多视角照片中快速恢复出一个可重光照的人脸资产。

- 用**多视角**的照片，主要是为了把人脸的几何和纹理还原得更好。比如只看一张正脸照，很难判断鼻尖有多高，从侧面就看得很清楚，还能拍到正面看不全的脸颊和耳朵。
- 要做到**快速**，需要用网络直接预测几何和贴图，这样不用每一个人都重新优化一遍了，我们最终的目标就是达到和逐人优化一样的效果。

## 预处理和先验

我们手里只有照片，没有几何、光照、相机信息，这就带来了两个问题：

1. 如果只要求渲染出来的人脸和原图尽可能像，那么照片中的阴影、高光都会被重建到人脸里。
2. 让网络学会从照片里恢复人脸的几何，需要大量的训练数据。

![阴影](/images/SwiftCap/relight.webp)

所以我们引入了两个先验：

- 用[OpenDelight](https://github.com/yxuhan/OpenDelight)给照片中的人脸去光照，这样训练的时候，就可以拿渲染结果和去光照后的照片做比较。
- 用[VGGT](https://vgg-t.github.io/)估计相机参数和各个视角的点云。

在送进这两个模型之前，我们先用RetinaFace检测人脸，用FaRL标出眼睛、鼻子、嘴唇等部位，再根据人脸前景的范围裁剪照片，统一缩放到512×512，整个流程如下：

<figure class="swiftcap-flow no-heti">

```mermaid
---
config:
  flowchart:
    wrappingWidth: 120
    diagramPadding: 5
    nodeSpacing: 42
    rankSpacing: 32
    curve: basis
---
flowchart TB
    accTitle: 从多视角照片提取颜色与几何
    views@{ img: "/images/SwiftCap/flow/views.webp", w: 280, constraint: "on" }
    face@{ img: "/images/SwiftCap/flow/crop.webp", w: 280, constraint: "on" }
    color@{ img: "/images/SwiftCap/flow/color.webp", w: 154, constraint: "on" }
    shape@{ img: "/images/SwiftCap/flow/geometry.webp", w: 154, constraint: "on" }

    views --> face
    face --> color
    face --> shape
```

<figcaption>预处理和先验流程</figcaption>
</figure>

## 从点云到 FLAME 网格

对照片里的同一个像素，我们从去光照图里取颜色，从 VGGT 预测的点云里取三维坐标，这样，每张照片就对应着一片带颜色的点云。

![彩色点云](/images/SwiftCap/colored-point-clouds.webp)

接下来我们希望把点云转换为有语义信息的网格，所以我们希望使用[FLAME](https://flame.is.tue.mpg.de/)的人脸模板，把我们的点云转换成FLAME拓扑的网格表示。

类似漫反射贴图，我们会在UV空间的每个像素里存RGB，那几何也类似可以存储XYZ。这样一来，几何和颜色都能用二维图像来表示，网络要做的就是**给UV图上的每个有效像素填入对应的 RGB 和 XYZ**。

<figure>
  <img src="/images/SwiftCap/uv-valid.png" width="384" alt="FLAME 模板在 UV 空间的二值掩码" />
  <figcaption>UV空间二值图</figcaption>
</figure>

## UV空间和照片的对应关系上

比如我们现在要给上唇的一个点填颜色，应该去正面照的哪个位置取？换成侧面照呢？我们考虑过两种办法：

- 把这个点投影到照片上，但问题在于，相机参数也是估计出来的，相机稍微偏一点，投影出来的一整片区域都会跟着偏。
- 直接预测照片和UV之间逐像素的对应关系，比如用 [RealDenseFace](https://arxiv.org/abs/2608.09238) 或者 [Pixel3DMM](https://simongiebenhain.github.io/pixel3dmm/)。

经过测试我们发现RealDenseFace预测的UV会更准一些。

<figure class="swiftcap-flow no-heti">

```mermaid
---
config:
  flowchart:
    wrappingWidth: 120
    diagramPadding: 5
    nodeSpacing: 38
    rankSpacing: 32
    curve: basis
---
flowchart TB
    accTitle: 同一个上唇位置在两张去光照照片中的对应
    uv@{ img: "/images/SwiftCap/flow/upper-lip.webp", w: 160, constraint: "on" }
    front@{ img: "/images/SwiftCap/flow/front.webp", w: 164, constraint: "on" }
    side@{ img: "/images/SwiftCap/flow/side.webp", w: 164, constraint: "on" }

    uv --> front
    uv --> side
```

<figcaption>RealDenseFace提供的对应</figcaption>
</figure>

有了这个对应，一个简单的做法就是用CNN提取每张照片的特征，按RealDenseFace给出的坐标把特征采样到 UV 空间，再把各个视角的特征融合起来，解码出RGB和XYZ。

<figure class="swiftcap-flow no-heti">

```mermaid
---
config:
  flowchart:
    diagramPadding: 5
    nodeSpacing: 40
    rankSpacing: 28
    curve: basis
---
flowchart TB
    accTitle: 从正面和侧面照片提取 CNN 特征，按 RealDenseFace 坐标采样到 UV 空间，融合后分别解码出 RGB 和 XYZ
    front@{ img: "/images/SwiftCap/flow/front.webp", w: 114, constraint: "on" }
    side@{ img: "/images/SwiftCap/flow/side.webp", w: 114, constraint: "on" }
    frontFeatures@{ img: "/images/SwiftCap/flow/cnn-front.webp", w: 114, constraint: "on" }
    sideFeatures@{ img: "/images/SwiftCap/flow/cnn-side.webp", w: 114, constraint: "on" }
    frontUV@{ img: "/images/SwiftCap/flow/cnn-front-uv.webp", w: 114, constraint: "on" }
    sideUV@{ img: "/images/SwiftCap/flow/cnn-side-uv.webp", w: 114, constraint: "on" }
    fused@{ img: "/images/SwiftCap/flow/cnn-fused.webp", w: 124, constraint: "on" }
    rgb@{ img: "/images/SwiftCap/flow/color-uv.webp", w: 114, constraint: "on" }
    xyz@{ img: "/images/SwiftCap/flow/shape-uv.webp", w: 114, constraint: "on" }

    front --> frontFeatures --> frontUV --> fused
    side --> sideFeatures --> sideUV --> fused
    fused -.-> rgb
    fused -.-> xyz
```

<figcaption>基于RealDenseFace的对应融合特征</figcaption>
</figure>

但训练结果跑出来一看，脸的形状已经挺像了，漫反射贴图却很糊，丢了不少细节。一个合理的怀疑是RealDenseFace给的坐标有偏差，虽然CNN提取的特征对位置没那么敏感，对于某一个视角偏一两个像素可能也没什么，但如果不同视角朝着不同方向偏移，最后融合的时候就很难保留高频细节了，而几何的高频信息比较少，所以重建效果会比较好。

![按RealDenseFace给出的坐标，将三个视角的漫反射贴图分别投影到UV空间](/images/SwiftCap/rdf-uv-views.webp)

## 交叉注意力

那能不能让网络自己去照片里找，看看上唇的这个点应该取哪些位置的特征？这个问题就很适合用Transformer里的交叉注意力来做，查询每一个UV空间应该注意图片空间哪个区域的特征，具体到我们的任务里，Q来自UV空间，K和V来自照片，具体来说通过他们的输入如下：

- 把UV坐标、标准FLAME人脸在UV空间的 XYZ和部位解析图拼起来，一共是2+3+1=6个通道，使用U-Net提取特征后得到 **Q**。

<div class="swiftcap-channels" role="group" aria-label="Q 的 6 个 UV 输入通道">
  <figure style="--channels: 2">
    <img src="/images/SwiftCap/channels/uv.webp" alt="UV 模板的 U 和 V 坐标" />
    <figcaption>UV坐标（U、V）</figcaption>
  </figure>
  <figure style="--channels: 3">
    <img src="/images/SwiftCap/channels/flame-xyz.webp" alt="标准 FLAME 人脸在 UV 空间的三维坐标" />
    <figcaption>FLAME坐标（X、Y、Z）</figcaption>
  </figure>
  <figure style="--channels: 1">
    <img src="/images/SwiftCap/channels/uv-parts.webp" alt="UV 模板的部位编号" />
    <figcaption>部位解析</figcaption>
  </figure>
</div>

- 把去光照后的RGB、VGGT估计并对齐后的XYZ、相机射线方向和照片里的部位解析图拼起来，一共是3+3+3+1=10个通道。用U-Net提取特征后，再用两个1×1卷积分别得到**K和V**。

<div class="swiftcap-channels" role="group" aria-label="K 和 V 共用的 10 个照片输入通道">
  <figure style="--channels: 3">
    <img src="/images/SwiftCap/channels/diffuse-rgb.webp" alt="去光照图的红、绿、蓝三个通道" />
    <figcaption>去光照图（R、G、B）</figcaption>
  </figure>
  <figure style="--channels: 3">
    <img src="/images/SwiftCap/channels/vggt-xyz.webp" alt="VGGT 点云对齐到 FLAME 后的三维坐标" />
    <figcaption>VGGT 坐标（X、Y、Z）</figcaption>
  </figure>
  <figure style="--channels: 3">
    <img src="/images/SwiftCap/channels/ray.webp" alt="相机射线方向在三个坐标轴上的分量" />
    <figcaption>射线方向（x、y、z）</figcaption>
  </figure>
  <figure style="--channels: 1">
    <img src="/images/SwiftCap/channels/photo-parts.webp" alt="照片中每个像素的部位编号" />
    <figcaption>部位解析</figcaption>
  </figure>
</div>

## 局部注意力的范围

如果在全图上算交叉注意力，上唇这个点的Q就要和照片里每个位置的K做一次点积。一张照片有512×512个位置，16个视角算下来，**光这一个点就要做约419万次点积**，而用来匹配的UV图上有13万多个有效点，所以必须要缩小注意力范围。

既然RealDenseFace已经给出了这个点在每张照片里的大致位置，那我们只在附近算注意力就行了。不过紧接着就又引入了一个问题，这个附近的范围是多大呢？

于是我们做了实验，以预测位置为中心画一个正方形窗口，参考位置落在窗口内的比例就是覆盖率，得到的结果如下：

| 单轴范围 | 像素数 | 覆盖率 |
| :--- | ---: | ---: |
| ±2 像素 | 25 | 55.03% |
| ±4 像素 | 81 | 87.72% |
| **±8 像素** | **289** | **98.21%** |
| ±16 像素 | 1,089 | 99.76% |

横纵方向各取 **±8 个像素** 就能覆盖 98.21% 的参考位置。此外，超过一半的参考位置都落在中间的5×5区域。所以我们在中间采得密一些，越往外采得越稀，使用下图右侧的采样方式，左图用作对照：

![橙点是预测位置，红叉是参考位置，圆圈标出离红叉最近的采样点。](/images/SwiftCap/sampling-grids.svg)

同样采 81 个点，按左图等间距采样，有 77.48% 的参考位置能在 1 个像素内找到有效采样点。换成右图的采样方式，这个比例提高到了 **91.62%**，可以有效提高比例。

## 网络架构

<figure class="swiftcap-flow swiftcap-network no-heti">
<div class="network-stage">
  <div class="stage-title">
    <b>特征编码</b><span>Q、K、V 各为 512 × 512 × 32</span>
    <input type="checkbox" aria-label="放大特征编码图" title="放大或还原" />
  </div>

```mermaid
---
config:
  flowchart:
    wrappingWidth: 82
    diagramPadding: 6
    nodeSpacing: 14
    rankSpacing: 42
    curve: linear
---
flowchart LR
    accTitle: UV 模板和每个视角的照片分别编码，得到共享的 Q 和逐视角的 K、V
    atlas@{ img: "/images/SwiftCap/flow/template.webp", label: "UV 模板 · 1024² × 6", w: 201, constraint: "on" }
    photo@{ img: "/images/SwiftCap/flow/photo.webp", label: "每个视角 · 512² × 10", w: 262, constraint: "on" }
    uvNet@{ img: "/images/SwiftCap/network/unet.svg#half", label: "U-Net", w: 106, constraint: "on" }
    photoNet@{ img: "/images/SwiftCap/network/unet.svg", label: "U-Net", w: 106, constraint: "on" }
    query@{ img: "/images/SwiftCap/network/query.webp", label: "Q", w: 80, constraint: "on" }
    kv@{ img: "/images/SwiftCap/network/key-value.webp", label: "K 和 V", w: 170, constraint: "on" }
    atlas --> uvNet -->|1×1| query
    photo --> photoNet -->|1×1| kv
```

</div>
<div class="network-stage">
  <div class="stage-title">
    <b>局部匹配与视角融合</b><span>仅展示 16 个视角中的 3 个</span>
    <input type="checkbox" aria-label="放大局部匹配与视角融合图" title="放大或还原" />
  </div>

```mermaid
---
config:
  flowchart:
    wrappingWidth: 88
    diagramPadding: 6
    nodeSpacing: 12
    rankSpacing: 48
    curve: basis
---
flowchart LR
    accTitle: 在各视角的上唇附近分别采样 K 和 V，生成逐视角 UV 特征，再沿视角维加权融合
    front@{ img: "/images/SwiftCap/network/local-front.webp", w: 246, constraint: "on" }
    oblique@{ img: "/images/SwiftCap/network/local-oblique.webp", w: 246, constraint: "on" }
    side@{ img: "/images/SwiftCap/network/local-side.webp", w: 246, constraint: "on" }
    frontUV@{ img: "/images/SwiftCap/network/matched-front.webp", w: 96, constraint: "on" }
    obliqueUV@{ img: "/images/SwiftCap/network/matched-oblique.webp", w: 96, constraint: "on" }
    sideUV@{ img: "/images/SwiftCap/network/matched-side.webp", w: 96, constraint: "on" }
    fused@{ img: "/images/SwiftCap/network/fused.webp", label: "融合特征", w: 124, constraint: "on" }
    front --> frontUV --> fused
    oblique -->|对 V 加权| obliqueUV -->|视角加权| fused
    side --> sideUV --> fused
```

</div>
<div class="network-stage">
  <div class="stage-title">
    <b>几何与漫反射解码</b><span>XYZ、RGB 各为 1024 × 1024 × 3</span>
    <input type="checkbox" aria-label="放大几何与漫反射解码图" title="放大或还原" />
  </div>

```mermaid
---
config:
  flowchart:
    wrappingWidth: 82
    diagramPadding: 6
    nodeSpacing: 14
    rankSpacing: 34
    curve: basis
---
flowchart LR
    accTitle: 两个解码器分别预测 XYZ 和漫反射 RGB，按顶点 UV 从 XYZ 图中采样 FLAME 网格，再贴上漫反射贴图
    fused@{ img: "/images/SwiftCap/network/fused.webp", label: "融合特征", w: 96, constraint: "on" }
    geometry@{ img: "/images/SwiftCap/network/decoder.svg", label: "双线性 ×2", w: 98, constraint: "on" }
    diffuse@{ img: "/images/SwiftCap/network/decoder.svg", label: "PixelShuffle ×2", w: 98, constraint: "on" }
    xyz@{ img: "/images/SwiftCap/flow/shape-uv.webp", label: "XYZ", w: 92, constraint: "on" }
    rgb@{ img: "/images/SwiftCap/flow/color-uv.webp", label: "漫反射 RGB", w: 92, constraint: "on" }
    mesh@{ img: "/images/SwiftCap/network/mesh.webp", label: "3,637 个顶点", w: 104, constraint: "on" }
    face@{ img: "/images/SwiftCap/network/textured.webp", label: "贴图效果", w: 122, constraint: "on" }
    fused --> geometry --> xyz --> mesh
    fused --> diffuse --> rgb
    mesh -.-> face
    rgb -..-> face
```

<style>
.swiftcap-network .network-stage {
  --accent: #548cb6;
  padding: 0.75rem;
  background: color-mix(in srgb, var(--accent) 5%, transparent);
  border: 1px solid color-mix(in srgb, var(--accent) 33%, transparent);
  border-radius: 8px;
}

.swiftcap-network .network-stage + .network-stage {
  --accent: #38917b;
  margin-top: 0.65rem;
}

.swiftcap-network .network-stage:last-of-type {
  --accent: #9280b5;
}

.swiftcap-network .stage-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.125rem 0.6rem;
  margin: 0 0 0.5rem 0.25rem;
  line-height: 1.45;
}

.swiftcap-network .stage-title span {
  margin-left: auto;
  font-size: 0.8rem;
  opacity: 0.78;
}

.swiftcap-network .stage-title input {
  appearance: none;
  cursor: zoom-in;
  width: 1.75rem;
  height: 1.75rem;
  color: inherit;
  background: linear-gradient(currentColor 0 0) center / 12px 1.5px no-repeat,
    linear-gradient(currentColor 0 0) center / 1.5px 12px no-repeat;
  border: 1px solid color-mix(in srgb, currentColor 25%, transparent);
  border-radius: 50%;
}

.swiftcap-network .stage-title input:checked {
  cursor: zoom-out;
  background-size: 12px 1.5px, 0 0;
}

.swiftcap-network .network-stage:has(input:checked) pre svg {
  min-width: 960px;
}

@media (max-width: 540px) {
  .swiftcap-network .stage-title span {
    order: 1;
    width: 100%;
  }

  .swiftcap-network .stage-title input {
    margin-left: auto;
  }
}

.swiftcap-network .labelBkg,
.swiftcap-network .labelBkg p,
.swiftcap-network .edgeLabel {
  background: transparent !important;
}

.swiftcap-network .edgeLabel foreignObject {
  transform: translateY(-15px);
}

.swiftcap-network .nodeLabel,
.swiftcap-network .edgeLabel {
  font-size: 15px;
  white-space: nowrap;
}

.swiftcap-network .flowchart-link {
  stroke-width: 1.4px !important;
}

.swiftcap-resources a {
  width: auto;
  min-width: 4.5rem;
  height: auto;
  grid-template-rows: 42px auto;
  gap: 0.3rem;
  padding: 0.3rem;
  font-size: 0.875rem;
}

.swiftcap-flow pre.mermaid {
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent !important;
  letter-spacing: normal;
}

.swiftcap-flow .image-shape path {
  fill: none;
  stroke: none;
}

.swiftcap-channels {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 1rem;
  margin: 1.5rem 0;
}

article .swiftcap-channels > figure {
  width: max(100px, calc(var(--channels) * min(33.33%, 104px)));
  margin: 0;
}

article:has(.swiftcap-flow) table {
  display: table;
  width: 100%;
  font-variant-numeric: tabular-nums;
}
</style>
