---
title: "GAMES101 学习笔记"
published: 2026-07-07
updated: 2026-12-26
description: "从几何变换、光栅化和着色到曲线曲面、光线追踪与光传输，再到相机成像、颜色和动画模拟。"
tags: [GAMES101]
toc: true
draft: true
---

[闫令琪 · GAMES101 现代计算机图形学入门 · 2020 年春季](https://sites.cs.ucsb.edu/~lingqi/teaching/games101.html)

## 第 1 讲 · 计算机图形学概述

### 渲染与视觉

<figure>
  <img src="/images/game101/01-overview/p36-model-image.png" width="1280" height="420" loading="lazy" alt="模型到图像的箭头表示渲染，反向箭头表示从图像推断模型">
  <figcaption>从模型生成照片时，相机位置是已知量。拿到照片反推模型时，相机位置本身就可能需要估计。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=36" target="_blank" rel="noopener noreferrer">第 1 讲 · p.36</a></figcaption>
</figure>

给定场景的几何、材质、光源和相机，计算相机看到的图像，这个过程叫作**渲染**。反过来，从一张图像估计这些量时，答案往往不唯一。表面的一块暗色，可能来自材质本身，也可能来自光源被挡住后形成的阴影。

### 光栅化、几何、光线追踪与动画

阳光落在红地毯上，旁边白墙靠近地面的部分也微微泛红。光先照到地毯，又从地毯反射到墙面，这部分颜色来自间接光照。若地毯的一角被风吹起，画面还会随时间变化。

- [光栅化](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=29)要找出地毯的三角形盖住了哪些像素。
- [几何](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=30)要描述卷起的边角。只在一块平面上换贴图，侧面看过去仍然是直的。
- [光线追踪](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=31)可以从墙脚找到地毯，再沿光路追到窗外的太阳。
- [动画与模拟](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_01.pdf#page=32)要算出下一帧里地毯的一角会落在哪里。

## 第 2 讲 · 向量与线性代数

### 点积与投影

给定表面上的一点 $P$ 和光源位置 $L$，先做减法。向量 $\mathbf l=L-P$ 从表面指向灯，长度 $r=\|\mathbf l\|$ 是距离。把它除以 $r$，得到单位方向 $\hat{\mathbf l}=\mathbf l/r$。零向量没有方向，不能归一化。

两个非零向量的点积为

$$
\mathbf a\cdot\mathbf b
=\|\mathbf a\|\|\mathbf b\|\cos\theta
$$

将向量 $\mathbf a$ 投影到单位向量 $\mathbf e$ 所在的轴上，投影长度和投影向量分别为

- **带符号的长度**是 $\mathbf a\cdot\mathbf e$。正负表示落在轴的哪一侧。
- **投影向量**是 $(\mathbf a\cdot\mathbf e)\mathbf e$。乘回方向，才得到向量。

例如 $\mathbf a=(3,4)^\top$，沿 $x$ 轴的投影长度是 3，投影向量是 $(3,0)^\top$。如果把 $\mathbf a$ 也归一化，点积就变成 $3/5$，此时量的是两个方向的接近程度。点积为正只说明夹角小于 $90^\circ$，两个方向仍可能差得很远。

把这两个数带回灯光的例子。若表面法线为 $(1,0)^\top$，灯在相对位置 $(3,4)^\top$，入射角余弦是 $3/5$。把灯移到 $(6,8)^\top$，方向和余弦都不变，距离却翻倍了。第 7 讲算照明时，**一个量管朝向，另一个量管远近**，两个都得留着。

### 正交单位基与坐标

<figure>
  <img src="/images/game101/02-linear-algebra/p28-orthonormal.png" width="1092" height="612" loading="lazy" alt="右手正交单位基的长度、两两点积和向量分解公式">
  <figcaption>最下面一行把同一个向量拆成三个方向的投影，再相加还原。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf#page=28" target="_blank" rel="noopener noreferrer">第 2 讲 · p.28</a></figcaption>
</figure>

设 $\mathbf u,\mathbf v,\mathbf w$ 是三根两两垂直的单位轴，$\mathbf p=x\mathbf u+y\mathbf v+z\mathbf w$。两边点乘 $\mathbf u$，后两项都为零，第一项只剩 $x$。

所以换到这组坐标轴下，只要做三次点积。向量的长度也能直接算成 $\sqrt{x^2+y^2+z^2}$。如果要换坐标的是一个**点**，还得先减去新坐标系的原点。第 4 讲的视图矩阵就是这样来的。

### 叉积与方向判断

$\mathbf a\times\mathbf b$ 垂直于这两个向量，方向由右手定则决定，长度是它们张成的平行四边形的面积。交换顺序，方向翻转。在右手系里，$\mathbf e_x\times\mathbf e_y=\mathbf e_z$。

<figure>
  <img src="/images/game101/02-linear-algebra/p25-cross.png" width="1436" height="616" loading="lazy" alt="左图给出两个有向向量，右图的点 P 位于三角形 ABC 内">
  <figcaption>从 A 走到 B，再到 C，最后回到 A。沿着三条有向边走，P 一直在左手边。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_02.pdf#page=25" target="_blank" rel="noopener noreferrer">第 2 讲 · p.25</a></figcaption>
</figure>

在 $x$ 向右、$y$ 向上的平面中，把二维向量的第三个分量补成零。对有向边 $A\to B$ 和待测点 $P$，只取叉积的 $z$ 分量，得到一个带符号的数，叫作边函数。

$$
E_{AB}(P)=(\overrightarrow{AB}\times\overrightarrow{AP})_z
$$

写成坐标就是 $E_{AB}(P)=(B_x-A_x)(P_y-A_y)-(B_y-A_y)(P_x-A_x)$。先把边想成从左向右的水平线，第二项为零。点在上方，结果为正，正好在前进方向的左侧。转动整张纸，带符号的面积不变，所以任意方向也能这样判。结果为零只能说明点和边共线，它还可能在延长线上。

对一个非退化三角形，沿同一绕序检查三条边。三个结果全正或全负，点就在内部。**符号能判断内外，绝对值除以 2 又是小三角形的面积。** 后面算重心坐标时，同样这三次计算还能告诉我们每个顶点占多少权重。

### 矩阵的行与列

矩阵乘向量时，沿着**行**看，每个输出分量都是一次点积。沿着**列**看，整个输出又是几列向量的加权和。若矩阵的两列是 $\mathbf u,\mathbf v$，就有

$$
[\,\mathbf u\ \mathbf v\,]
\begin{bmatrix}x\\y\end{bmatrix}=x\mathbf u+y\mathbf v
$$

把一组正交单位轴放在行里，可以读出一个向量在这组基下的坐标。把变换后的单位轴放在列里，则可以构造对应的线性变换。

## 第 3 讲 · 二维和三维变换

### 旋转、缩放、镜像与错切

矩阵左乘列向量。把二维单位基 $(1,0)^\top$ 乘上矩阵，就会取出它的第一列。第二列同理。知道两根坐标轴经过变换后分别指向哪里，就能写出整个线性变换。

例如绕原点逆时针旋转 $\theta$，第一根轴变到 $(\cos\theta,\sin\theta)^\top$，第二根轴比它再多转 $90^\circ$。把这两列拼起来就是

$$
R(\theta)=
\begin{bmatrix}
\cos\theta&-\sin\theta\\
\sin\theta&\cos\theta
\end{bmatrix}
$$

绕 $z$ 轴旋转时，$x,y$ 仍按这个二维矩阵变换，$z$ 保持不动。要转回来，只需把角度换成 $-\theta$。代入上式就能看到 $R^{-1}=R(-\theta)=R^\top$。

旋转矩阵满足 $R^\top R=I$。两个点一起旋转，差向量变成 $R\Delta$，距离的平方为 $\Delta^\top R^\top R\Delta=\Delta^\top\Delta$。旋转保持长度和夹角。

同样的办法也适用于缩放、镜像和错切。

| 变换 | 新坐标 | 几何效果 |
| --- | --- | --- |
| 缩放 | $(s_x x,s_y y)$ | 只把横向拉长一倍，圆变成椭圆 |
| 关于 $y$ 轴镜像 | $(-x,y)$ | 左右互换，绕序翻转 |
| 水平错切 | $(x+ky,y)$ | $x$ 轴上的点不动，越高的点横移越多 |

### 齐次坐标与平移

任何线性变换都满足 $A\mathbf 0=\mathbf 0$。平移却能把原点送到别处。所以在原来的维数下，单靠一个矩阵乘法无法实现非零平移。

给点补一个 1，给方向向量补一个 0。这样，线性变换 $A$ 和平移 $\mathbf t$ 可以写进同一个**仿射变换**。

$$
\begin{bmatrix}
 A&\mathbf t\\
 \mathbf 0^\top&1
\end{bmatrix}
\begin{bmatrix}\mathbf x\\w\end{bmatrix}
=
\begin{bmatrix}A\mathbf x+w\mathbf t\\w\end{bmatrix}
$$

平移一张桌子，桌角的位置会变，桌沿的方向不变。代入 $w=1$ 和 $w=0$ 就能看出来。

<figure>
  <img src="/images/game101/03-transformations/p26-homogeneous.png" width="1264" height="812" loading="lazy" alt="课件列出点和向量的加减，并在最后问两个点相加会得到什么">
  <figcaption>两个点相减，末位是 0。一个点加一个向量，末位仍是 1。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_03.pdf#page=26" target="_blank" rel="noopener noreferrer">第 3 讲 · p.26</a></figcaption>
</figure>

两个桌角的横坐标为 2 和 6，中点在 4。桌子向右平移 10，两个坐标变为 12 和 16，中点也向右平移了 10。一般来说，要让点的加权组合跟随整体平移，权重之和就得是 1。

在齐次坐标里，$(2,1)+(6,1)=(8,2)$，把各项除以末位，就得到中点 $(4,1)$。更一般地，$(x,y,z,w)$ 在 $w\ne0$ 时表示三维点 $(x/w,y/w,z/w)$。透视投影也要用到这次除法。

### 复合变换的顺序

<figure>
  <img src="/images/game101/03-transformations/p34-order.png" width="1352" height="920" loading="lazy" alt="同一个钟面先平移再旋转，以及先旋转再平移的结果">
  <figcaption>看钟面中心。上排平移出来的距离也跟着转了，下排最后一步始终水平向右。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_03.pdf#page=34" target="_blank" rel="noopener noreferrer">第 3 讲 · p.34</a></figcaption>
</figure>

取点 $(1,0)$，向右平移 1，再绕原点逆时针转 $90^\circ$，得到 $(0,2)$。交换顺序，先转到 $(0,1)$ 再向右移，得到 $(1,1)$。

连乘 $TR\mathbf p$ 时，离点最近的 $R$ 先执行。矩阵乘法满足结合律，所以可以把一串变换预先乘好，再应用到每个顶点上。它一般不满足交换律，顺序要保留。

要绕任意点 $\mathbf c$ 转，先把 $\mathbf c$ 移到原点，转完再移回去。

$$
M=T(\mathbf c)\,R\,T(-\mathbf c)
$$

旋转中心 $\mathbf c$ 先到原点，旋转时保持不动，最后回到原位。

### 绕任意轴旋转

一条直线要给出轴上的一点 $\mathbf c$ 和单位方向 $\mathbf a$。同一个方向，可以穿过门的合页，也可以穿过门的中央。若约定旋转轴经过原点，给出方向就够了。

从轴上的 $\mathbf c$ 指向待旋转点 $P$，得到向量 $\mathbf v=P-\mathbf c$。沿轴的分量保持不动，垂直于轴的分量在一个二维平面里旋转。如果点恰好在轴上，后一项就是零，点留在原处。

$$
\begin{aligned}
\mathbf v_\parallel&=(\mathbf a\cdot\mathbf v)\mathbf a\\
\mathbf v_\perp&=\mathbf v-\mathbf v_\parallel
\end{aligned}
$$

$\mathbf a\times\mathbf v_\perp$ 和 $\mathbf v_\perp$ 垂直且等长，刚好给出平面里另一个方向。于是

$$
\begin{aligned}
P'={}&\mathbf c+\mathbf v_\parallel\\
 &+\mathbf v_\perp\cos\theta\\
 &+(\mathbf a\times\mathbf v_\perp)\sin\theta
\end{aligned}
$$

这就是 [Rodrigues 旋转公式的几何推导](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04_supp.pdf)。取 $\mathbf a=(0,0,1)^\top$，就回到了在 $xy$ 平面内旋转的情形。

## 第 4 讲 · 模型、视图与投影变换

拍一张照片，要先摆好物体，选好相机位置，再决定取景范围。这三个动作分别对应 Model、View 和 Projection。按列向量的写法，一个顶点依次经过

$$
\mathbf p_{\rm clip}=P\,V\,M\,\mathbf p_{\rm local}
$$

下标 $\mathrm{clip}$ 表示齐次裁剪坐标。后续还要裁剪、做齐次除法，再通过视口变换得到屏幕坐标。

### 右手坐标系中的旋转方向

<figure>
  <img src="/images/game101/04-mvp/p8-rotations.png" width="1400" height="840" loading="lazy" alt="课件把沿 x、y、z 轴的三个旋转矩阵排在一起，标出绕 y 轴时正弦项的符号">
  <figcaption>先找出保持不动的那根轴，再看另两根轴按什么次序转动。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=8" target="_blank" rel="noopener noreferrer">第 4 讲 · p.8</a></figcaption>
</figure>

按右手定则，绕 $z$ 轴正转 $90^\circ$，$+x$ 转到 $+y$。把 $x,y,z$ 循环换位，绕 $x$ 轴时是 $+y$ 转到 $+z$，绕 $y$ 轴时则是 **$+z$ 转到 $+x$**。因此沿用上一讲的二维旋转，最后一种应该按 $(z,x)$ 的顺序代入。把输出排回 $(x,y,z)$，就得到

$$
\begin{aligned}
x'&=x\cos\theta+z\sin\theta\\
y'&=y\\
z'&=-x\sin\theta+z\cos\theta
\end{aligned}
$$

把 $(0,0,1)$ 和 $90^\circ$ 代进去，结果正好是 $(1,0,0)$。用[欧拉角](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=9)组合三个旋转时，还要说清旋转顺序。把手机平放在桌面上，绕桌面固定的横轴和纵轴各转 $90^\circ$。复原后交换顺序再试，屏幕最后朝向的方向就不同。

### 模型变换和视图变换

模型变换 $M$ 把物体从自己的局部坐标系放进世界。譬如一把椅子的原点在坐垫中心，先绕自身中心旋转，再搬到桌子旁。另一把椅子可以复用同一份顶点数据，只换一个 $M$。

视图变换 $V$ 把世界中的点改用相机坐标表示。相机和整间屋子一起向右挪一米，照片不会变。既然只关心相对位置，就可以把相机搬到原点，让它看向 $-z$，上方对齐 $+y$，并对所有物体施加相同的变换。

[课件](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=13)用三个量描述相机。位置 $\mathbf e$，朝前的方向 $\mathbf g$，大致向上的方向 $\mathbf t$。先把 $\mathbf g$ 归一化，再构造向右、向上、向后的三根单位轴。

$$
\begin{aligned}
\mathbf r&=\frac{\mathbf g\times\mathbf t}{\|\mathbf g\times\mathbf t\|}\\
\mathbf u&=\mathbf r\times\mathbf g\\
\mathbf b&=-\mathbf g
\end{aligned}
$$

再算一次叉积得到 $\mathbf u$，可以去掉原来「向上」方向里沿视线的分量。若 $\mathbf t$ 和 $\mathbf g$ 平行，左右就没法确定，需要另选一个向上方向。

对世界中的点 $X$，先减去相机位置，再沿三根轴分别做投影。

$$
X_{\rm view}=
\begin{bmatrix}
\mathbf r^\top\\
\mathbf u^\top\\
\mathbf b^\top
\end{bmatrix}
(X-\mathbf e)
$$

相机位置 $\mathbf e$ 变换后落在原点。正前方 3 个单位的点 $X=\mathbf e+3\mathbf g$，在第三根轴上的坐标是 $(-\mathbf g)^\top(3\mathbf g)=-3$，符合相机朝向 $-z$ 的约定。

<figure>
  <img src="/images/game101/04-mvp/p16-axes.png" width="1700" height="296" loading="lazy" alt="在课件的逆旋转矩阵中，相机的轴按列放置，转置得到视图旋转">
  <figcaption>左边按列放相机的轴，右边按行放。两者变换的方向正好相反。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=16" target="_blank" rel="noopener noreferrer">第 4 讲 · p.16</a></figcaption>
</figure>

把三根轴按列拼成 $Q=[\,\mathbf r\ \mathbf u\ \mathbf b\,]$。相机坐标是 $(1,0,0)$ 的方向，左乘 $Q$ 得到的正是世界里的 $\mathbf r$。所以 $Q$ 把相机方向变回世界方向。

反过来，将世界中的向量写成相机坐标需要 $Q^{-1}$。由于列向量两两正交且长度为 1，有 $Q^{-1}=Q^\top$。完整的视图矩阵为

$$
V=
\begin{bmatrix}
Q^\top&-Q^\top\mathbf e\\
\mathbf 0^\top&1
\end{bmatrix}
$$

先平移再旋转，所以最后一列是 $-Q^\top\mathbf e$，相机位置也要用新的坐标轴来表示。

### 正交投影与标准立方体

<figure>
  <img src="/images/game101/04-mvp/p20-rays.png" width="1028" height="548" loading="lazy" alt="透视投影的投影线交于相机光心，正交投影的投影线互相平行">
  <figcaption>看红球和黄球在成像面上留下的圆。左图里远处的球更小，右图里两者一样大。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=20" target="_blank" rel="noopener noreferrer">第 4 讲 · p.20</a></figcaption>
</figure>

想象从相机往前看，每隔一米放一块与屏幕平行的玻璃。正交投影的投影线都垂直于玻璃，彼此平行。每块玻璃上框出来的范围一样大，所以可见范围是长方体。透视投影的投影线经过同一个光心，越远框得越大。用近、远两个平面截一下，就得到视锥台。

相机朝 $-z$ 看，水平方向的左、右边界记作 $l,r$，竖直方向的下、上边界记作 $b,t$。沿视线的坐标和距离符号相反。

| 位置 | 相机坐标的 $z$ | 到相机的轴向距离 |
| --- | ---: | ---: |
| 近平面 | $n$ | $N=-n$ |
| 远平面 | $f$ | $F=-f$ |
| 中间一点 | $z$ | $d=-z$ |

坐标满足 $f<n<0$，距离满足 $0<N<F$。例如正前方 3 个单位的点，$z=-3$，$d=3$。偏离光轴后，$d$ 仍是沿轴量的深度，通常小于点到相机的直线距离。

<figure>
  <img src="/images/game101/04-mvp/p23-ortho.png" width="1384" height="388" loading="lazy" alt="一个偏离原点的长方体先平移到中心，再沿三轴缩放到标准立方体">
  <figcaption>两次变换处理的是取景范围。每个顶点都跟着做同一套变换。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=23" target="_blank" rel="noopener noreferrer">第 4 讲 · p.23</a></figcaption>
</figure>

正交投影希望把 $[l,r]\times[b,t]\times[f,n]$ 映射到 $[-1,1]^3$。只看 $x$ 轴，先减去区间中心，再除以半宽。

$$
x_{\rm ndc}=\frac{x-(l+r)/2}{(r-l)/2}
$$

例如 $[2,6]$ 的中心是 4，半宽是 2。左边界 2 变成 $-1$，中心 4 变成 0，右边界 6 变成 $1$。对 $y,z$ 重复同样的操作，就得到正交投影矩阵。

标准立方体描述归一化后的可见范围。三角形经过同样的平移和缩放仍然是三角形。若横纵缩放比例不同，形状会暂时改变，视口变换时还会按屏幕宽高分别缩放。

<figure>
  <img src="/images/game101/04-mvp/p24-ortho-matrix.png" width="1032" height="272" loading="lazy" alt="正交投影矩阵等于缩放矩阵乘以将长方体中心移到原点的平移矩阵">
  <figcaption>从右往左读。按图里的深度约定，近平面映到 +1，远平面映到 −1。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=24" target="_blank" rel="noopener noreferrer">第 4 讲 · p.24</a></figcaption>
</figure>

两个点落在同一个像素时，横纵坐标无法区分谁在前面，第三个分量保留给后续的深度测试。

### 透视投影与相似三角形

<figure>
  <img src="/images/game101/04-mvp/p30-similar.png" width="1448" height="480" loading="lazy" alt="原点、空间点与它在近平面上的投影共线，两个直角三角形相似">
  <figcaption>看图中两条竖线。它们的高度之比，等于各自到光心的轴向距离之比。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=30" target="_blank" rel="noopener noreferrer">第 4 讲 · p.30</a></figcaption>
</figure>

设光心在原点，空间点为 $(x,y,z)$。从光心向这个点作射线，射线上各点的坐标可以写成 $s(x,y,z)$。它和近平面相交时 $sz=n$，所以 $s=n/z=N/d$。这就得到投影后的横纵坐标。

$$
x'=\frac{N}{d}x,\qquad y'=\frac{N}{d}y
$$

一根与成像面平行的尺子，沿视线移到两倍深处，在图上的长度就减半了。近大远小来自这个 $1/d$。还有一个容易忽略的后果。把 $(x,y,d)$ 同时放大一倍，横纵投影却完全不变。仅凭它在照片里的位置，分不出这个点在射线的哪一段。

这里把虚拟成像平面选在近平面上，方便直接用近平面的宽高推导投影。固定视场角时，向前或向后移动成像平面，投影尺寸和取景范围会同比缩放。近平面的位置还决定哪些几何会被裁掉。

### 从视锥台到标准立方体

<figure>
  <img src="/images/game101/04-mvp/p29-frustum.png" width="1208" height="460" loading="lazy" alt="视锥台的四条侧棱经过变换后变为长方体的平行棱">
  <figcaption>近平面上的点不动，越远的截面横向和纵向收得越多。同一条视线上的点有了相同的横纵坐标。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=29" target="_blank" rel="noopener noreferrer">第 4 讲 · p.29</a></figcaption>
</figure>

相似三角形已经能算出图像坐标。接下来要保留深度、裁掉视野外的部分，还想和正交投影共用同一套归一化。看任意一个深度为 $d$ 的截面，它的宽高都是近平面的 $d/N$ 倍。刚才投影时恰好乘上 $N/d$，所以**各截面投影后都和近平面一样大**。把它们按深度排好，便是图里的长方体。

$$
M_{\rm persp}=M_{\rm ortho}\,S
$$

这里 $S$ 负责把不同深度的截面对齐，$M_{\rm ortho}$ 再把长方体移到原点、缩放到标准立方体。要让齐次除法得到 $nx/z$ 和 $ny/z$，先输出 $nx,ny$，把 $z$ 放到第四个分量。还缺第三行。相同深度的截面挤完仍然等深，所以第三行与 $x,y$ 无关，先写成 $az+b$。

$$
S=\begin{bmatrix}
n&0&0&0\\
0&n&0&0\\
0&0&a&b\\
0&0&1&0
\end{bmatrix}
$$

除以 $w=z$ 后，深度变成 $z'=(az+b)/z$。让近、远两个截面的深度都保持原值，就有

$$
\begin{aligned}
an+b&=n^2\\
af+b&=f^2
\end{aligned}
\quad\Rightarrow\quad
\begin{aligned}
a&=n+f\\
b&=-nf
\end{aligned}
$$

[这就确定了矩阵的第三行](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_04.pdf#page=36)。透视除法后 $z'=n+f-nf/z$，近远平面的深度不变，中间各层的间距却变了。相同的实际距离放在远处，对应的深度差会更小。深度缓冲精度有限时，远处两个几乎重合的面就容易出现前后交替的闪烁。

### 裁剪与透视除法

矩阵乘完得到的是齐次裁剪坐标。三角形跨出视野时，先沿边界裁出仍在视野内的部分。再把保留下来的顶点的 $x,y,z$ 分别除以 $w$，得到**归一化设备坐标**（NDC）。到这里才有前面说的标准立方体。即使落在立方体里，物体也可能被别的物体挡住。

课件推导选了 $w=z$，眼前的点有 $w<0$。在要求眼前 $w>0$ 的图形管线里，可以将上面的 $S$ 整体乘以 $-1$，改用 $w=-z$。四个分量一起变号，除法后的结果不变。近远端各映到哪个深度值，还要另看具体约定。

## 第 5 讲 · 光栅化（三角形的离散化）

### 从视场角到屏幕坐标

相机的取景范围也可以用垂直视场角、宽高比和近远距离确定。沿中线将近平面分成两半，便能从视场角算出近平面上、下、左、右四条边的位置。

对于左右、上下对称的视锥台，设竖直视场角为 $\theta_y$，屏幕宽高比为 $a=W/H$。

$$
\begin{aligned}
t&=N\tan(\theta_y/2),& b&=-t\\
r&=at,& l&=-r
\end{aligned}
$$

直角三角形只占视野的上半边，因此计算时使用半个垂直视场角。

接下来做**视口变换**。左下角为原点，$x$ 向右、$y$ 向上，NDC 的两个坐标分别从 $[-1,1]$ 映到 $[0,W]$ 和 $[0,H]$。

$$
\begin{aligned}
x_s&=\tfrac W2(x_{\rm ndc}+1)\\
y_s&=\tfrac H2(y_{\rm ndc}+1)
\end{aligned}
$$

<figure>
  <img src="/images/game101/05-rasterization/p11-viewport.png" width="1000" height="312" loading="lazy" alt="视口矩阵分别用宽和高的一半缩放和移动横纵坐标">
  <figcaption>第三行把深度原样传下去。屏幕的分辨率到这一步才直接出现在矩阵里。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=11" target="_blank" rel="noopener noreferrer">第 5 讲 · p.11</a></figcaption>
</figure>

例如屏幕分辨率为 $1600\times900$。若投影窗口的宽高比也是 $16:9$，一个正对相机的圆在 NDC 中的横纵半径可以分别为 0.09 和 0.16。视口变换后，横向半径是 $800\times0.09=72$ 像素，纵向半径是 $450\times0.16=72$ 像素，屏幕上看到的仍然是圆。

### 像素与帧缓冲

课上从[显像管的逐行扫描](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=20)讲到[液晶屏](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=23)和[电子墨水屏](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=25)。它们让一个位置亮起来的方式不同，渲染程序却都可以先算出一张二维的颜色表，放在[帧缓冲区](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=21)里。至于屏幕上某个位置是透过背光、主动发光，还是反射环境光，留给显示设备处理。

视口变换只把三角形的三个顶点送到了屏幕坐标系里。这三个点可以带小数，帧缓冲区却按整数索引。**光栅化**（rasterization）要找出三角形覆盖了哪些采样位置，才能知道哪些格子可能需要更新。

### 三角形顶点的屏幕坐标

取一块 $8\times8$ 的屏幕，竖直视场角 $90^\circ$，近平面和远平面到相机的距离为 $N=1,F=9$。近平面横纵范围都是 $[-1,1]$，因此 $x_{\rm ndc}=x/d$，$y_{\rm ndc}=y/d$。一块向远处倾斜的三角形投影如下。

| 顶点 | 相机坐标 | 屏幕坐标 |
| --- | --- | --- |
| A | $(-1,-1,-2)$ | $(2,2)$ |
| B | $(3,-3,-6)$ | $(6,2)$ |
| C | $(-1,1,-2)$ | $(2,6)$ |

以 B 为例，横坐标是 $3/6=0.5$，再映到屏幕得到 $4(0.5+1)=6$。A 和 B 在相机空间的高度分别为 $-1$ 和 $-3$，两者的 $y/d$ 却都是 $-0.5$，因而投影在同一条水平线上。

<figure>
  <img src="/images/game101/05-rasterization/p9-centers.png" width="872" height="616" loading="lazy" alt="四列三行的像素网格，黑点在每个像素的中心">
  <figcaption>蓝色像素的索引是 (2, 1)，中心坐标是 (2.5, 1.5)。图里的小网格只用来说明坐标约定。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=9" target="_blank" rel="noopener noreferrer">第 5 讲 · p.9</a></figcaption>
</figure>

按从零开始的索引，像素 $(3,3)$ 覆盖 $[3,4]\times[3,4]$。如果每个像素只采一次，通常就在中心 $p=(3.5,3.5)$ 采样。屏幕右边界是 8，最后一列的索引却是 7，中心在 7.5。

### 用边函数判断覆盖

三个不共线的点恰好确定一个平面。它们围成的三角形是凸的，可以用边函数判断内外，也便于对内部的属性做插值。把曲面拆成许多三角形之后，我们可以反复使用同一套覆盖测试。

把刚才的 $p$ 代入第 2 讲的边函数。先看底边，$B-A=(4,0)$，$p-A=(1.5,1.5)$，所以 $E_{AB}=4\times1.5=6$。三条边算完是

$$
(E_{AB},E_{BC},E_{CA})=(6,4,6)
$$

三个值都为正，中心落在三角形内。这里算出的 6、4、6 还可以顺手验一次。它们的和是 16，除以 2 得到 8，正是底 4、高 4 的大三角形面积。第 9 讲要用这些小三角形的面积求插值权重。

<div class="figure-grid">
<figure>
  <img src="/images/game101/05-rasterization/p43-box.png" width="840" height="732" loading="lazy" alt="蓝色包围盒框住三角形，盒内红点是被覆盖的采样点">
  <figcaption>只遍历包围盒和屏幕相交的部分，再逐点检查三条边。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=43" target="_blank" rel="noopener noreferrer">第 5 讲 · p.43</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/05-rasterization/p42-edge.png" width="724" height="740" loading="lazy" alt="两个三角形共享一条边，黑色采样点恰好落在共享边上">
  <figcaption>共享边上的采样点只应计入其中一个三角形，两个三角形需要采用一致的边界规则。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_05.pdf#page=42" target="_blank" rel="noopener noreferrer">第 5 讲 · p.42</a></figcaption>
</figure>
</div>

往右挪一个像素，中心变成 $(4.5,3.5)$，刚好在 $x+y=8$ 这条斜边上。两边都不收，可能留缝。两边都收，混合颜色时就可能画两遍。一种常用约定是左上填充规则，让共享边只由一侧负责。

## 第 6 讲 · 光栅化（反走样与深度测试）

### 锯齿、摩尔纹和倒转的车轮

一条边只穿过像素的一小角，中心测试会给它 0。再挪一点，边刚过中心，结果突然变成 1。真实覆盖面积连续变化，屏幕上只能看到一格一格的跳变。

<figure>
  <img src="/images/game101/06-antialiasing/p33-alias.png" width="1272" height="476" loading="lazy" alt="高频蓝线与低频黑线穿过同一组离散样本">
  <figcaption>两条频率不同的曲线经过同一批白色采样点。只保留这些点，就无法从中区分原来的两条曲线。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=33" target="_blank" rel="noopener noreferrer">第 6 讲 · p.33</a></figcaption>
</figure>

这就是走样（aliasing）。不同的连续信号在采样点上完全一样，采完之后便无法唯一确定原来的信号。图里的高频变化会被误认成缓慢起伏。

[衬衫上的摩尔纹](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=16)是空间采样不足。视频里车轮好像在倒转，是时间采样不足。假设轮子有 12 根完全相同的辐条，转过 $30^\circ$ 就和原来一样。每帧向前转 $28^\circ$，拍到的画面与每帧向后转 $2^\circ$ 完全相同。

### 采样前的低通滤波

<figure>
  <img src="/images/game101/06-antialiasing/p25-filter.png" width="1392" height="784" loading="lazy" alt="同一张棋盘格分别先采样再模糊、先滤波再采样">
  <figcaption>看远处的格子。左边虽然模糊了，错误的宽条纹还在。右边的小格子逐渐过渡到平均色。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=25" target="_blank" rel="noopener noreferrer">第 6 讲 · p.25</a></figcaption>
</figure>

如果一个像素覆盖了很多黑白格，拿中心那个点的颜色代表整片区域，可能全黑也可能全白。先求区域平均，再把结果写进像素，明暗就稳定得多。把已经出现的粗条纹再模糊一次，很难知道哪些条纹原本就存在。

把黑白条纹写成一行数 $0,1,0,1,\ldots$。从左边开始隔一个读一个，得到一整行 0。此时再把结果模糊，也分不出原图是纯黑还是黑白相间。若采样前先对相邻两项取平均，结果就稳定在 0.5。

傅里叶变换把信号分解成不同频率的波。缓慢的明暗变化主要在低频，锐利的边缘含有很多高频成分。卷积在空间域做加权求和，在频域则对应相乘。低通滤波器会削弱高频。

规则采样会让频谱以采样频率为间隔重复。相邻副本一旦重叠，高频和低频就混到一起了。

<figure>
  <img src="/images/game101/06-antialiasing/p51-spectrum.png" width="1196" height="540" loading="lazy" alt="采样频率较高时频谱副本相互分离，采样频率较低时相邻副本重叠">
  <figcaption>先看上排两个相邻梯形之间的空隙。下排圈出的位置已经重叠，采完之后再做低通，也很难把混在一起的成分分开。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=51" target="_blank" rel="noopener noreferrer">第 6 讲 · p.51</a></figcaption>
</figure>

- 提高采样率，把副本拉开。
- 采样前低通，把每份频谱占用的范围缩小。

对理想带限信号，采样率高于最高频率的两倍，就可以避免频谱重叠。三角形边界是突变，含有任意高的频率。实际渲染中只能用有限次采样和滤波减轻走样。

### 像素覆盖率与多重采样

先假设三角形颜色均匀，背景也只有一种颜色。用一个像素宽的方框做平均时，要求的其实就是**三角形盖住了这个像素的几分之几**。

<div class="figure-grid">
<figure>
  <img src="/images/game101/06-antialiasing/p63-samples.png" width="1096" height="624" loading="lazy" alt="每个像素里放置二乘二的采样点，落在三角形里的点标成红色">
  <figcaption>每格有 4 个样本，红点表示覆盖。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=63" target="_blank" rel="noopener noreferrer">第 6 讲 · p.63</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/06-antialiasing/p67-average.png" width="1096" height="624" loading="lazy" alt="平均四次覆盖测试得到百分之二十五、五十、七十五或一百的覆盖率">
  <figcaption>看顶端的格子。4 个点里有 3 个在内部，估计覆盖率为 75%。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_06.pdf#page=67" target="_blank" rel="noopener noreferrer">第 6 讲 · p.67</a></figcaption>
</figure>
</div>

如果前景是白色、背景是黑色，在线性颜色空间里，三个白样本和一个黑样本平均得到 $0.75$。这里的 $2\times2$ 指 **4 个采样位置**，$4\times4$ 则是 16 个。

课件用这个例子解释多重采样。对实际实现，还要分清**测几次覆盖**和**算几次颜色**。

- **SSAA** 在更密的采样位置上分别求覆盖、深度和着色，再合并。
- **MSAA** 为每个子样本保留覆盖和深度。常见配置下，同一个三角形在一个像素里的多个样本可以共享一次着色结果。它对几何边缘很有效，三角形内部密集的纹理仍然可能闪烁。

若前方的红色三角形只盖住左边两个样本，后面的蓝色三角形盖住全部四个样本，正确结果是两红两蓝。整格只存一个最近深度时，右边的蓝色也可能被挡掉。因此 MSAA 需要按采样位置记录深度。

### 深度测试与 Z-Buffer

画家算法先画远处，再用近处的物体覆盖它。可两个三角形相交时，左边可能是 A 挡住 B，右边却是 B 挡住 A。三块物体之间甚至能[循环遮挡](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=6)。给整个三角形排一个统一的先后次序就行不通了。

**Z-Buffer 把问题缩小到一个采样位置。** 三角形覆盖某处时，会为这个位置产生一份候选数据，叫作片元。同一个像素可能先后收到许多片元。颜色缓冲区存目前看到的颜色，深度缓冲区存对应的深度，新的候选只和这里已经留下的结果比较。

<figure>
  <img src="/images/game101/07-shading/p8-depth.png" width="1432" height="636" loading="lazy" alt="同一个立方体场景的彩色渲染结果和深度缓冲区可视化">
  <figcaption>看立方体中间的洞。露出来的是后面的地面，深度图也会在洞口突然变化。图中灰度是深度的可视化。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=8" target="_blank" rel="noopener noreferrer">第 7 讲 · p.8</a></figcaption>
</figure>

用正深度 $d$，把初值设为 $+\infty$。三个不透明片元依次到达，深度是 5、2、4。第一次写入 5，第二次用 2 替换，最后的 4 通不过测试。调换绘制顺序，最近的仍然是 2。

这里不需要对所有三角形排序。每个候选样本只做一次比较，工作量取决于总共测试了多少个样本。一个铺满屏幕的三角形比远处只占几格的三角形贵得多。

深度比较的方向取决于存储的量。用轴向距离时近处小，按前面投影矩阵的约定，近处的 $z_{\rm ndc}$ 却更大。

| 存的量 | 近端 | 远端 | 谁更近 |
| --- | ---: | ---: | --- |
| 轴向距离 $d$ | $N$ | $F$ | 小的 |
| $z_{\rm ndc}$ | $+1$ | $-1$ | 大的 |
| $\tfrac12(1-z_{\rm ndc})$ | 0 | 1 | 小的 |

如果前面是一块半透明玻璃，只留下最近一层就会把玻璃后的墙丢掉。深度测试能判断墙在玻璃后面，玻璃透过多少光还得另算。

## 第 7 讲 · 着色（光照与基本着色模型）

### 漫反射与入射角

可见性决定相机看见哪一块表面。着色（shading）计算这块表面朝相机方向反射的光。

所有方向都从着色点出发。记单位法线为 $\mathbf n$，从表面指向光源、相机的单位向量分别为 $\mathbf l,\mathbf v$。注意光实际是沿 $-\mathbf l$ 照到表面上的。先只考虑一盏没有被遮挡的点光源。

<figure>
  <img src="/images/game101/07-shading/p25-lambert.png" width="1348" height="596" loading="lazy" alt="相同面积的平面正对光束和倾斜六十度时截获的光线数量">
  <figcaption>把小平面转过 60°，它沿着光束方向看过去的面积减半，接到的光也减半。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=25" target="_blank" rel="noopener noreferrer">第 7 讲 · p.25</a></figcaption>
</figure>

从灯的位置往下看，面积为 $A$ 的小平面只占正对着灯时的 $\cos\theta$ 倍，$\theta$ 是法线和 $\mathbf l$ 的夹角。把它转到侧面，几乎就只看见一条线。再转过去，灯照到背面。单面表面的正面照明因此取 $\max(0,\mathbf n\cdot\mathbf l)$。

用不同半径的球包住同一个各向均匀发光的点光源。半径变为两倍，球面面积变为四倍，同样的光通量分摊到单位面积上只剩四分之一。这就是[距离平方反比](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=26)的来源。

按课上的简化模型，把表面颜色系数记作 $k_d$，点光源强度记作 $I$，距离记作 $r$。合起来就是[漫反射项](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_07.pdf#page=27)。

$$
L_d=k_d\frac{I}{r^2}\max(0,\mathbf n\cdot\mathbf l)
$$

沿用同一个着色点，逐次改变光源位置、表面朝向和观察方向，可以分清这几项的作用。

- 把点光源沿原方向移到两倍距离，$I/r^2$ 变成原来的 $1/4$。
- 再把表面从正对光源转到倾斜 $60^\circ$，余弦变成 $1/2$。两次合起来，漫反射项剩下 $1/8$。
- 最后只移动相机，让它仍看得见同一个表面点。理想漫反射项不再变化，公式里没有 $\mathbf v$。

### 半程向量与镜面高光

看一个釉面杯子。绕到侧面，杯子上的花纹还在原处，亮斑却移走了。要算高光，观察方向也要参与进来。

当相机正好对着镜面反射方向时，法线平分 $\mathbf l$ 和 $\mathbf v$ 的夹角。把两根等长的箭头从同一点画出来，补成菱形，沿对角线走就是它们的和。对角线也平分夹角，所以 Blinn–Phong 把两个**单位**向量相加，再归一化，得到[半程向量](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=8)。

$$
\mathbf h=\frac{\mathbf l+\mathbf v}{\|\mathbf l+\mathbf v\|}
$$

在光照到的正面，$\mathbf h$ 越接近法线，镜面高光项就越强。

$$
L_s=k_s\frac{I}{r^2}\max(0,\mathbf n\cdot\mathbf h)^p
$$

指数 $p$ 控制亮斑有多集中。例如点积为 $0.9$ 时，$0.9^8\approx0.43$，$0.9^{64}\approx0.0012$。正中间的 $1^p$ 始终是 1，稍微偏一点的地方却暗得很快，所以亮斑变窄。

模型还加了一项与方向无关的[环境光](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=11) $L_a=k_a I_a$，粗略补偿没有直接照到的部分。合起来得到

$$
L=L_a+L_d+L_s
$$

<figure>
  <img src="/images/game101/08-pipeline/p12-lighting.png" width="1368" height="452" loading="lazy" alt="同一模型的环境光、漫反射、高光和三者相加的结果">
  <figcaption>单看最左边，能看出轮廓，却很难看出表面朝向。中间两项分别给出了明暗起伏和亮斑。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=12" target="_blank" rel="noopener noreferrer">第 8 讲 · p.12</a></figcaption>
</figure>

常量环境光能让背光面亮起来，却不能表现红地毯反射到墙上的颜色。局部着色模型只使用当前点的几何、材质和光源信息。即使光源和杯子之间多了一本书，公式里的距离和夹角也不变。要得到投影，还需单独判断光源能否照到这个点。

## 第 8 讲 · 着色频率、图形管线与纹理映射

### 面着色、顶点着色与片元着色

<figure>
  <img src="/images/game101/08-pipeline/p19-shading.png" width="1356" height="940" loading="lazy" alt="不同网格密度下，逐面、逐顶点和逐像素着色的球体对比">
  <figcaption>横着看第一排，三颗球的三角形数量相同。右边的高光已经很圆，外轮廓却仍然有棱角。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=19" target="_blank" rel="noopener noreferrer">第 8 讲 · p.19</a></figcaption>
</figure>

- **Flat shading** 用面法线为整个三角形算一次颜色，相邻面之间能看见突变。
- **Gouraud shading** 在三个顶点分别着色，再把颜色插值到内部。
- **Phong shading** 先在片元位置插值顶点法线等属性，重新归一化法线，再在片元处计算光照。

高光落在三角形内部时，三个顶点的高光值可能都接近零，插值就会漏掉它。以一条边的中点为例，设两端单位法线为 $(-0.6,0.8)$ 和 $(0.6,0.8)$，半程向量近似为固定的 $(0,1)$，高光指数取 32。

- 先算高光，两端都是 $0.8^{32}\approx0.00079$，取完平均仍然这么暗。
- 先插法线，中点得到 $(0,0.8)$，重新归一化得到 $(0,1)$。这次点积是 1，高光项也是 1。

两种结果差了上千倍。光照计算包含归一化和乘方，和插值交换顺序会改变结果。**Phong shading** 描述在哪里着色，**Blinn–Phong** 描述用什么公式算光照，两者可以一起使用。

### 顶点法线与法线变换

知道球心 $O$ 和表面点 $P$，就能直接取 $\operatorname{normalize}(P-O)$。只有三角网格时，先把两条边叉乘得到面法线，再对[共享顶点的相邻面](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=20)做平均，最后归一化。

叉积的长度是三角形面积的两倍。把未经归一化的叉积相加，相当于按面积加权。先把每个面法线归一化再加，才是每个面权重相同。立方体的棱角要保持锐利，棱两侧就要保留各自的法线，不能跨过去平均。

切向量 $\mathbf t$ 和法线 $\mathbf n$ 应该满足 $\mathbf n^\top\mathbf t=0$。如果线性部分是可逆矩阵 $A$，切线变为 $A\mathbf t$，我们想让新法线仍与它垂直。

$$
(A^{-\top}\mathbf n)^\top(A\mathbf t)
=\mathbf n^\top\mathbf t=0
$$

例如切线是 $(1,1)$，法线是 $(-1,1)$。横向放大两倍后，切线变成 $(2,1)$。法线也照着放大会变成 $(-2,1)$，点积已经是 $-3$。用逆转置得到 $(-1/2,1)$，点积才回到 0。用于着色前还要归一化。

### 图形管线中的顶点与片元

<figure>
  <img src="/images/game101/08-pipeline/p23-pipeline.png" width="1332" height="894" loading="lazy" alt="从顶点处理到帧缓冲的图形管线，同一组四个顶点组成两个三角形">
  <figcaption>顺着中间一列看。先有顶点和三角形，光栅化之后才有一格格等待着色的片元。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=23" target="_blank" rel="noopener noreferrer">第 8 讲 · p.23</a></figcaption>
</figure>

1. **顶点着色器**把顶点变到裁剪空间，同时传出法线、纹理坐标等属性。图元装配把顶点连成三角形。
2. 经过裁剪、齐次除法和视口变换，三角形落到屏幕上。**光栅化器**检查哪些采样位置被覆盖，给片元插值出属性。
3. **片元着色器**读取属性，查询纹理、计算颜色。深度测试判断是否被挡住。通过测试后，还可能和缓冲区里的颜色混合。

一个像素可能先后收到好几个片元（fragment）。若能提前确定某个片元一定会被挡住，硬件就可能跳过它的着色计算。

### 纹理坐标与曲面参数化

给三角形的每个角再配一对 $(u,v)$，表示它在二维贴图里的位置。同一个三角形现在有两套坐标，一套决定画到屏幕的哪里，一套决定去贴图的哪里取值。转动相机时，眼角在屏幕上的位置会变，它在贴图里对应的 UV 却可以保持不动。

<figure>
  <img src="/images/game101/08-pipeline/p41-texture.png" width="1396" height="764" loading="lazy" alt="左侧是贴好纹理的脸，右侧是相同模型在 UV 空间展开的贴图与三角网格">
  <figcaption>在两张图里找同一只眼睛。右边的眼睛变了形，贴回左边的曲面时又对上了。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_08.pdf#page=41" target="_blank" rel="noopener noreferrer">第 8 讲 · p.41</a></figcaption>
</figure>

着色时按 $(u,v)$ 查询贴图，将读到的颜色作为漫反射系数 $k_d$。网格只给出了三角形各顶点的 UV，三角形内部的坐标要通过插值得到。

## 第 9 讲 · 着色（重心插值与纹理过滤）

### 重心坐标与面积比

先在屏幕上找位置。对三角形内的点 $p$，希望把它写成三个顶点的加权平均。

$$
p=\lambda_A A+\lambda_B B+\lambda_C C
$$

三个权重相加为 1。在顶点 A 处，权重是 $(1,0,0)$。沿着对边 BC 走，A 的权重始终为零。三角形的重心则是三个权重都等于 $1/3$ 的那个点。

<figure>
  <img src="/images/game101/09-textures/p9-areas.png" width="1320" height="708" loading="lazy" alt="连接内部点和三个顶点，把三角形划为三个小三角形">
  <figcaption>顶点 A 的权重要看对面的三角形 pBC。p 越靠近 A，pBC 的面积越大。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=9" target="_blank" rel="noopener noreferrer">第 9 讲 · p.9</a></figcaption>
</figure>

小三角形 $pBC$ 和大三角形 $ABC$ 共用底边 BC，所以面积之比也是它们到 BC 的高之比。用第 2 讲的边函数就能直接算。

$$
\lambda_A=\frac{E_{BC}(p)}{E_{BC}(A)}
$$

沿用光栅化中的三角形，三个屏幕顶点是 $(2,2),(6,2),(2,6)$。大三角形面积为 8，边函数算出的是两倍面积，所以分母为 16。对像素中心 $p=(3.5,3.5)$，三条边的结果按**对边**顺序排好，得到

$$
\begin{aligned}
(\lambda_A,\lambda_B,\lambda_C)
&=\frac{1}{16}(4,6,6)\\
&=(1/4,3/8,3/8)
\end{aligned}
$$

这组权重能还原屏幕上的 $p$。在透视投影下，它和三维表面上对应点的权重一般不同。

### 透视投影下的中点

<figure>
  <img src="/images/game101/09-textures/cs248a-p16.png" width="1348" height="556" loading="lazy" alt="从相机看向一条倾斜的红线段，线段中点的投影与屏幕上两端投影的中点错开">
  <figcaption>看屏幕中间的两个黑点。proj(P) 是空间中点的投影，下面的 Pmid 才是投影线段的中点。 <a href="https://gfxcourses.stanford.edu/cs248a/winter25content/media/texture/04_texture.pdf#page=16" target="_blank" rel="noopener noreferrer">Stanford CS248A · p.16</a></figcaption>
</figure>

先看 AB 这条边。屏幕上的中点是 $(4,2)$，两端各占一半。可空间里的 A、B 分别是 $(-1,-1,-2)$ 和 $(3,-3,-6)$，取它们的中点得到 $(1,-2,-4)$。投影后横坐标为

$$
x_s=4(1+1/4)=5
$$

空间中点投影后的横坐标是 5，而投影线段的中点在 4。要投影到 $x_s=4$，空间点的 $x$ 必须为 0。沿着 AB 从 $-1$ 走到 $3$，只要走四分之一就到了 0。

假设 A 是红色，B 是蓝色，颜色沿空间线段线性变化。投影线段的中点应该有 **75% 的红和 25% 的蓝**。靠近相机的那一段在屏幕上占得更长。

### 透视校正插值

记屏幕重心坐标为 $\lambda_i$，空间中的重心坐标为 $\beta_i$，顶点到相机的轴向距离为 $d_i$。[透视投影会改变重心坐标](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=12)，原因就在于每个顶点投影时除以了不同的深度。

只看横坐标，省掉所有顶点共用的焦距和视口变换。设空间点在三角形上的权重为 $\beta_i$，有 $x=\sum_i\beta_i x_i$，轴向深度 $d=\sum_i\beta_i d_i$。投影以后

$$
\begin{aligned}
\frac{x}{d}
&=\frac{\sum_i \beta_i x_i}{d}\\
&=\sum_i\frac{\beta_i d_i}{d}\frac{x_i}{d_i}
\end{aligned}
$$

$y$ 也有同样的关系。右边的 $x_i/d_i$ 是投影后的顶点横坐标，前面的系数之和等于 1。所以屏幕权重是 $\lambda_i=\beta_i d_i/d$。每个权重除以相应的深度，再归一化，得到

$$
\beta_i=\frac{\lambda_i/d_i}{\sum_j\lambda_j/d_j}.
$$

AB 中点的屏幕权重各为 $1/2$，两端深度为 2 和 6。相除得到 $1/4$ 和 $1/12$，归一化后正好是 $3/4$ 和 $1/4$。**计算仍在屏幕上进行，结果等价于在三维三角形上找到对应点，再做线性插值。**

一般管线使用透视除法前的 $w_i$ 做校正。课件取 $w_i=z_i=-d_i$，相同的负号会在分子和分母中抵消。正交投影或三个顶点深度相同时，直接使用屏幕权重即可。

再回到三角形内部的 $p=(3.5,3.5)$。三个深度依次为 $2,6,2$。

| 顶点 | $\lambda_i$ | $\lambda_i/d_i$ | $\beta_i$ |
| --- | ---: | ---: | ---: |
| A | $1/4$ | $1/8$ | $1/3$ |
| B | $3/8$ | $1/16$ | $1/6$ |
| C | $3/8$ | $3/16$ | $1/2$ |

B 和 C 的屏幕权重一样大，B 却远得多。校正后 B 的权重只是 C 的三分之一。现在知道这个采样点落在三角形的什么位置了。颜色、法线、UV 只要在三角形表面上线性变化，都可以拿同一组 $\beta$ 加权。若插的是法线，着色前还要归一化。

给三个顶点依次分配 UV 坐标 $(0,0),(1,0),(0,1)$。只有 B 提供非零的 $u$，只有 C 提供非零的 $v$，所以

$$
(u,v)=(\beta_B,\beta_C)=(1/6,1/2)
$$

如果直接用屏幕权重，就会查到 $(3/8,3/8)$。哪怕三角形的轮廓完全正确，花纹也会贴歪。

<figure>
  <img src="/images/game101/09-textures/cs248a-p17.png" width="1264" height="660" loading="lazy" alt="两个三角形组成同一块棋盘，直接插值时格线在对角线处转折，透视校正后格线连贯">
  <figcaption>沿着一条格线穿过橙色对角线。左图的线在这里拐了弯，右图里的直线仍然是直线。 <a href="https://gfxcourses.stanford.edu/cs248a/winter25content/media/texture/04_texture.pdf#page=17" target="_blank" rel="noopener noreferrer">Stanford CS248A · p.17</a></figcaption>
</figure>

### 相机深度与 NDC 深度

先看手里存的是哪一种深度。上面的中间一列加起来是 $3/8$，也就是 $1/d$，因此相机空间的轴向深度为 $8/3$。把三维坐标按校正后的权重相加，得到

$$
X=(-1/3,-1/3,-8/3)
$$

重新投影，两个轴都是 $4(1-1/8)=3.5$，回到了原来的像素中心。

由投影矩阵可知，$z_{\rm ndc}$ 已经是 $1/d$ 的一次函数，可以直接按屏幕重心坐标插值。本例 $N=1,F=9$，三个顶点的 NDC 深度依次是 $-1/8,-7/8,-1/8$。插值结果为 $-13/32$，与把 $d=8/3$ 代回深度公式完全相同。

### 纹素中心与双线性插值

上一步从**三个顶点**得到连续的 UV。这一步要从**离散的纹素**（texel）中估计该位置的颜色。两个插值的对象不同。

<figure>
  <img src="/images/game101/09-textures/p23-magnify.png" width="1388" height="560" loading="lazy" alt="同一块眼睛纹理放大后，最近邻、双线性与双三次过滤的对比">
  <figcaption>看眼睑和头发。最近邻的色块边界清楚可见，双线性让过渡连续，但原图里没有的细节不会凭空出现。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=23" target="_blank" rel="noopener noreferrer">第 9 讲 · p.23</a></figcaption>
</figure>

设一张 $4\times4$ 的小纹理，UV 原点在左下角。最左边那个纹素覆盖 $u\in[0,1/4]$，中心在 $1/8$。若把中心标为第 0 列，就要让 $4\times(1/8)$ 算出来的半格回到 0。这就是下面减去 $0.5$ 的原因。

$$
(x_t,y_t)=(4u-0.5,4v-0.5)
$$

刚才的 $(1/6,1/2)$ 对应 $(1/6,1.5)$。它在第 0、1 列之间，离左边中心六分之一格，纵向正好落在第 1、2 行中间。

<figure>
  <img src="/images/game101/09-textures/p19-bilinear.png" width="776" height="788" loading="lazy" alt="红点在四个纹素中心之间，s 和 t 表示相对左下角的横向和纵向偏移">
  <figcaption>图中的黑点是纹素中心。先在上下两行各插一次，再在两行的结果之间插一次。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=19" target="_blank" rel="noopener noreferrer">第 9 讲 · p.19</a></figcaption>
</figure>

假设只看一个颜色通道，下面两个值是 30、90，上面两个值是 90、150。

$$
\begin{aligned}
c_0&=30+(90-30)/6=40\\
c_1&=90+(150-90)/6=100\\
c&=(40+100)/2=70
\end{aligned}
$$

这就是双线性插值。若沿用未经校正的 UV，换算后正好落在 $(1,1)$，会拿到 90。**查的位置错了，再平滑的过滤也找不回正确的颜色。**

三角形内部的插值决定去哪里取样，纹理内部的插值决定该位置对应的纹理值。若这张纹理存的是线性灰度，只考虑漫反射，刚查到的 70 对应 $k_d=70/255$。

用相机空间里的两条边做叉积，$(B-A)\times(C-A)=(8,0,8)$。归一化后，法线为 $(1,0,1)/\sqrt 2$。让光源位于这个表面点沿 $+z$ 方向 2 个单位处，强度为 4。

$$
L_d=\frac{70}{255}\cdot\frac{4}{2^2}\cdot\frac{1}{\sqrt{2}}
\approx 0.194
$$

移动光源时，纹理中读出的 70 不变，着色结果却会随光照方向和距离改变。

### 纹理缩小与走样

<figure>
  <img src="/images/game101/09-textures/p25-grid.png" width="1388" height="764" loading="lazy" alt="透视缩短的网格地面，参考图与逐点采样图的对比">
  <figcaption>远处的细线挤进同一个屏幕像素。右图出现了原来没有的粗纹路和断线。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=25" target="_blank" rel="noopener noreferrer">第 9 讲 · p.25</a></figcaption>
</figure>

一个像素在屏幕上占一小块面积，把它映回纹理，也会覆盖一片区域，叫作这个像素的**纹理足迹**（footprint）。

<figure>
  <img src="/images/game101/09-textures/p26-footprint.png" width="1372" height="828" loading="lazy" alt="屏幕像素映射到纹理后，从小于一格逐渐变为覆盖多个纹素的斜四边形">
  <figcaption>蓝点是中心，浅紫色才是整个像素对应的区域。只读中心附近的四个纹素，在右侧会遗漏大部分信息。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=26" target="_blank" rel="noopener noreferrer">第 9 讲 · p.26</a></figcaption>
</figure>

镜头贴近地面时，一个纹素可能铺到好几个像素上，需要在纹素之间补值。看向远处时，一个像素可能盖住几十个纹素，需要估计整片区域的平均值。又回到了第 6 讲的先滤波、后采样。

### Mipmap 层级与三线性插值

把原图记作第 0 层，每次把相邻 $2\times2$ 的纹素预先过滤成一个，宽、高各减半。第 3 层一个纹素大致汇总了原图 $8\times8$ 的区域。

<figure>
  <img src="/images/game101/09-textures/p32-pyramid.png" width="1376" height="780" loading="lazy" alt="一张 128 乘 128 的纹理逐级预过滤到单个纹素">
  <figcaption>越往后，单个纹素代表的原图范围越大，细节也越少。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=32" target="_blank" rel="noopener noreferrer">第 9 讲 · p.32</a></figcaption>
</figure>

对于边长是 2 的幂的正方形贴图，整条链占用的纹素总数约为原图的 $1+1/4+1/16+\cdots=4/3$。多花约三分之一的空间，就能复用许多不同尺度的平均结果。

<figure>
  <img src="/images/game101/09-textures/p35-lod.png" width="1380" height="708" loading="lazy" alt="屏幕中心样本和右侧、上侧的邻点映射到纹理后，形成两条长度不同的向量">
  <figcaption>屏幕上相隔一个像素的两个采样点，在纹理上的距离可以用第 0 层的纹素数来衡量。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=35" target="_blank" rel="noopener noreferrer">第 9 讲 · p.35</a></figcaption>
</figure>

设原图宽高为 $W_t,H_t$，用 $\mathbf q=(W_tu,H_tv)$ 表示纹素单位的坐标。比较同一个三角形上相邻屏幕位置的 $\mathbf q$。

$$
\begin{aligned}
L_x&=\|\mathbf q(x+1,y)-\mathbf q(x,y)\|\\
L_y&=\|\mathbf q(x,y+1)-\mathbf q(x,y)\|\\
L&=\max(L_x,L_y)
\end{aligned}
$$

第 $D$ 层的一个纹素，沿每个方向覆盖原图的 $2^D$ 个纹素。希望这个长度和 $L$ 接近，就令 $2^D=L$，所以 $D=\log_2 L$。实际会限制在已有层级内。$L\le1$ 时直接用第 0 层。

如果屏幕上向右一格跨过 6 个纹素，向上一格跨过 2 个，$D=\log_2 6\approx2.585$。硬选第 2 层或第 3 层，镜头一动就可能看见明显分界。于是先在两层各做一次双线性插值，再在两次结果间做线性插值。

$$
c\approx0.415\,c_2+0.585\,c_3
$$

这就是三线性插值。第三个方向是 **Mipmap 层级**。

### 各向异性过滤

假设像素足迹是 $16\times1$ 的长条。取最长边来选 Mipmap，会选到第 4 层，近似用 $16\times16$ 的区域求平均。长边方向需要的过滤强度够了，短边方向却混进了周围很多不该取的颜色。

<div class="figure-grid">
<figure>
  <img src="/images/game101/09-textures/p42-trilinear.png" width="728" height="728" loading="lazy" alt="使用三线性 Mipmap 过滤的地面，远处网格逐渐变糊">
  <figcaption>三线性过滤。远处的线条先糊成一片。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=42" target="_blank" rel="noopener noreferrer">第 9 讲 · p.42</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/09-textures/p43-anisotropy.png" width="728" height="728" loading="lazy" alt="对同一地面使用各向异性过滤，远处仍能辨认分开的线条">
  <figcaption>各向异性过滤。沿着地面看得更远，横向细节保留得更多。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=43" target="_blank" rel="noopener noreferrer">第 9 讲 · p.43</a></figcaption>
</figure>
</div>

各向异性过滤会考虑足迹的长短和方向。一种直观做法是按短边选较细的层级，沿长边多取几个样本再合并。课件还展示了把宽高分别缩小的 [Ripmap](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_09.pdf#page=45)，适合轴对齐的矩形。斜着的足迹还可以用椭圆加权平均（EWA）近似。

## 第 10 讲 · 纹理的应用与几何的基本表示

### 环境贴图

纹理可以看作一张查找表。表面颜色通常按 $(u,v)$ 查询，环境光则适合按方向查询。

用光滑的金属球照出周围的房间。先由视线和法线算出反射方向，再沿这个方向去查**环境贴图**。经纬图越靠近两极拉伸越严重。立方体贴图（cube map）把相机放在立方体中心，朝六个面各拍一张图。查的时候先看方向向量哪个分量的绝对值最大，再根据正负确定是哪一面。

<figure>
  <img src="/images/game101/10-geometry/p12-cubemap.png" width="1376" height="616" loading="lazy" alt="从立方体中心出发的方向和六个面中的一个相交，面内位置对应二维坐标">
  <figcaption>方向决定落在哪一面，交点决定在这张图上查哪里。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=12" target="_blank" rel="noopener noreferrer">第 10 讲 · p.12</a></figcaption>
</figure>

同一个方向在房间中央看到的是窗户，在墙角可能只看见墙。一张环境贴图只记录一个位置周围的光。把它用于别的位置，相当于假定环境足够远，平移引起的视差可以忽略。

### 高度图、法线贴图和位移贴图

把一道划痕直接画成颜色贴图上的暗线，光源移到另一边时，线条仍然是暗的。真实凹槽两侧的朝向不同，明暗会随光照方向改变。要表现这种变化，可以修改着色时使用的法线。

<figure>
  <img src="/images/game101/10-geometry/p15-height.png" width="820" height="392" loading="lazy" alt="黑色曲线表示原表面，橙色曲线表示高度起伏，P 点处的法线需要随坡度改变">
  <figcaption>给整张高度图加同一个常数，曲线整体抬高，斜率却不变。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=15" target="_blank" rel="noopener noreferrer">第 10 讲 · p.15</a></figcaption>
</figure>

**凹凸映射（bump mapping）** 用一张高度图 $h(u,v)$ 存相对起伏。比较相邻纹素的高度，估计两个方向上的坡度，再用坡度修正着色法线。课件把一小片表面看作局部平面，原法线沿 $+z$，此时可写成

$$
\mathbf n'=\operatorname{normalize}(-h_u,-h_v,1)
$$

这里的 $h_u,h_v$ 是换算到局部切平面两个轴上的高度变化率。沿第一个方向走，切向量是 $(1,0,h_u)$。和 $(-h_u,-h_v,1)$ 点乘，得到 $-h_u+h_u=0$。另一个方向也一样。地面向右升高，垂直于坡面的法线就要向左偏，负号由此而来。

**法线贴图（normal map）** 可以直接存这个方向。常见的切线空间法线贴图把方向分量从 $[-1,1]$ 编到 $[0,1]$。平坦处的 $(0,0,1)$ 变成 $(0.5,0.5,1)$，所以大片区域呈蓝紫色。

读取时对每个通道做逆变换 $2c-1$。设解码后的三个分量为 $(a,b,c)$，局部切向轴和法线分别为 $\mathbf T,\mathbf B,\mathbf N$。将 $a\mathbf T+b\mathbf B+c\mathbf N$ 归一化后，就得到用于着色的法线。

**位移映射（displacement mapping）** 则用高度真正改变表面位置，例如沿法线移动顶点。要表现细小的起伏，网格也得足够密。

<figure>
  <img src="/images/game101/10-geometry/p18-silhouette.png" width="844" height="468" loading="lazy" alt="同一张高度图分别用于扰动法线和移动表面，右边球体外轮廓出现真实起伏">
  <figcaption>先挡住球的内部，只看球和背景的分界。左边仍然是圆，右边的边界已经起伏。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=18" target="_blank" rel="noopener noreferrer">第 10 讲 · p.18</a></figcaption>
</figure>

纹理里还可以存预先算好的遮挡。比如鼻翼和脸颊的交界处，朝外看能见到的环境比较少，环境光遮蔽（AO）贴图就在这里偏暗。把灯移到另一边，鼻子投下的阴影会移动，烘焙好的 AO 却不会跟着移动。

<figure>
  <img src="/images/game101/10-geometry/p20-ao.png" width="1340" height="728" loading="lazy" alt="人脸的普通着色、展开的环境光遮蔽贴图和乘上遮蔽后的结果">
  <figcaption>比较眼窝、鼻翼和下巴。中间这张灰度图刻画的是周围几何造成的遮挡。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=20" target="_blank" rel="noopener noreferrer">第 10 讲 · p.20</a></figcaption>
</figure>

坐标也可以有三个分量。[给大理石做纹理](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=19)时，用物体内部的 $(x,y,z)$ 查询同一个三维函数，切开后，新露出的截面自然也有花纹。[体数据](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=21)则可以在每个体素里记录密度，渲染时沿视线读取许多层。

### 隐式表示与显式表示

对单位球，可以直接判断一个空间点是否在球内，也可以按参数生成球面上的点。这两个操作各适合一种表示。

**隐式表示**给出坐标必须满足的条件。令

$$
F(x,y,z)=x^2+y^2+z^2-1
$$

球面就是 $F=0$。刚才那个点代进去得到 $0.01$，在球外。反过来，随便给定 $x,y$ 再去解 $z$，可能有两个解，也可能一个都没有。[把球换成圆环](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=34)，找出表面上分布均匀的点就更费事了。

**显式表示**可以直接列出点和连接关系，也可以用参数生成点。用极角 $\theta$ 和方位角 $\phi$ 描述球面，给一对参数，立即得到一个表面点。

$$
\mathbf p(\theta,\phi)=
\begin{bmatrix}
\sin\theta\cos\phi\\
\sin\theta\sin\phi\\
\cos\theta
\end{bmatrix}
$$

等间隔取经纬度时，每个纬圈的点数一样，周长却从赤道向两极逐渐减小，采样点自然集中在两极附近。

### 有符号距离与几何布尔运算

同一个球面也可以写成 $D(\mathbf x)=\|\mathbf x\|-1=0$。沿半径走到离球心 3 个单位的地方，$F=8$，$D=2$。最近的球面离我们只有 2 个单位。两个函数的零点和正负号都相同，只有后者的绝对值恰好等于到表面的最短距离。这种函数叫**有符号距离函数**（SDF）。

约定内部为负。一个点要落在两个实体的并集里，只需至少有一个函数值为负，所以可以取较小值。交集要求两者都在内部，取较大值。把 B 的符号翻转再求交，就能从 A 中挖去 B。

<figure>
  <img src="/images/game101/10-geometry/p44-csg.png" width="1408" height="400" loading="lazy" alt="圆柱和球用并、交、差三种布尔运算构造出三个实体">
  <figcaption>想象在球心放一个探针，依次判断它是否属于三个结果。这个过程就是构造实体几何（CSG）。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=44" target="_blank" rel="noopener noreferrer">第 10 讲 · p.44</a></figcaption>
</figure>

$$
\begin{aligned}
F_{A\cup B}&=\min(F_A,F_B)\\
F_{A\cap B}&=\max(F_A,F_B)\\
F_{A\setminus B}&=\max(F_A,-F_B)
\end{aligned}
$$

这样组合能判断内外，却可能破坏距离。只看一维，两个区间分别是 $[-3,1]$ 和 $[-1,3]$。原点到各自最近的边界都只有 1，两个有符号距离取最小值仍是 $-1$。但并集是 $[-3,3]$，原点到并集边界的有符号距离是 $-3$。**两段原本最近的边界，合并后都藏到了内部。**

<figure>
  <img src="/images/game101/10-geometry/p47-sdf.png" width="1368" height="308" loading="lazy" alt="圆与方形的距离场逐渐混合，零等值线从两个分量变为一个，再趋近圆形">
  <figcaption>留意中间的几步。原来分开的两块连在了一起，过程中没有指定哪个顶点应该连向谁。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=47" target="_blank" rel="noopener noreferrer">第 10 讲 · p.47</a></figcaption>
</figure>

把函数值采样到三维网格上，再找出所有取同一个值的位置，就得到**等值面**（level set）。[CT 数据](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=50)可以按某个密度值提取表面，[液体](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=51)可以用零等值面跟踪界面。两滴水合在一起时，函数值变了，连通关系也能跟着变。代价是网格要足够细，否则两滴水间的细缝可能一开始就没采到。

课上还举了[分形](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_10.pdf#page=52)的例子。反复应用一条生成规则就能得到复杂的边界。能简短地描述一个形状，并不意味着容易求交、编辑或把它画出来。

## 第 11 讲 · 几何（曲线与曲面）

### 点云、网格与拓扑

把不同角度拍到的人脸深度投回三维空间，得到许多带颜色的点。把脸转到侧面，原本挤在一起的点可能露出缝隙。要在点与点之间填上表面，先得知道它们能不能连。

<div class="figure-grid">
<figure>
  <img src="/images/game101/11-curves-surfaces/p7-pointcloud.png" width="992" height="388" loading="lazy" alt="离散的红蓝点经过不同处理，形成连续或平滑的表面">
  <figcaption>一组点之间，可能有不止一种补法。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=7" target="_blank" rel="noopener noreferrer">第 11 讲 · p.7</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/11-curves-surfaces/p8-mesh.png" width="1408" height="536" loading="lazy" alt="同一个圆柱形物体的光滑着色和多边形线框">
  <figcaption>网格明确指定了哪些顶点围成同一个面。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=8" target="_blank" rel="noopener noreferrer">第 11 讲 · p.8</a></figcaption>
</figure>
</div>

**顶点坐标描述形状，面片索引记录连接关系。** 例如嘴唇快要闭合时，跨过唇缝的两个点可能比同一片嘴唇上的邻点还近。只按欧氏距离连边，就容易把原本分开的两片表面连接起来。

打开课件里的 [OBJ 例子](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=9)，`v` 是位置，`vt` 是纹理坐标，`vn` 是法线，`f` 给出一个面各个角对应的索引。假设相邻两个面里分别出现 `3/7/2` 和 `3/12/2`。它们指向同一个位置 3 和同一条法线 2，却要查不同的纹理坐标 7 和 12。

把一张纸卷成圆筒就能理解这个接缝。纸的左右边在三维里贴到了一起，在贴图里仍是两条相距很远的边。读模型时若只按位置编号去重，其中一边就会查错 UV。硬边两侧要保留不同法线，也是同一个道理。

### Bézier 曲线与 de Casteljau 算法

给四个控制点 $P_0,P_1,P_2,P_3$。先把问题缩小到两个点。参数 $t$ 从 0 变到 1 时，

$$
\operatorname{lerp}(A,B,t)=(1-t)A+tB
$$

从 A 匀速走到了 B。现在在三条相邻的控制边上，同时走完全程的 $t$ 倍，得到三个点。把这三个点再连起来，重复同样的动作，得到两个点。最后再插一次，只剩一个点 $B(t)$。整个过程中，每一层用的是**同一个 $t$**。

<figure>
  <img src="/images/game101/11-curves-surfaces/p22-casteljau.png" width="1312" height="668" loading="lazy" alt="四个控制点逐层插值得到三个点、两个点和曲线上的一个点">
  <figcaption>蓝线上的点来自最后一次线性插值。它所在的那条短线段还给出了曲线在这里的切线方向。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=22" target="_blank" rel="noopener noreferrer">第 11 讲 · p.22</a></figcaption>
</figure>

这就是 de Casteljau 算法。取 $t=1/2$，每一步都在取中点。第一层是三条控制边的中点，第二层又各取一次中点，最后得到

$$
B(1/2)=\frac{P_0+3P_1+3P_2+P_3}{8}
$$

参数 $t=1/2$ 时，中间两个控制点各占 $3/8$。曲线通常不会经过这两个控制点，此时也未必恰好走完一半弧长。

每次插值都给左端乘 $1-t$，右端乘 $t$。三层以后，从 $P_0$ 一直选左端只有一种走法。从 $P_1$ 到最终结果要选一次右端，这一次可以发生在三层中的任何一层。展开得到

$$
\begin{aligned}
B(t)={}&(1-t)^3P_0\\
&+3(1-t)^2tP_1\\
&+3(1-t)t^2P_2\\
&+t^3P_3
\end{aligned}
$$

一般的 $n$ 次曲线就有了[伯恩斯坦基函数](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=27)。

$$
\begin{aligned}
w_i(t)&=\binom ni(1-t)^{n-i}t^i\\
B(t)&=\sum_{i=0}^n w_i(t)P_i
\end{aligned}
$$

把所有权重加起来，相当于展开 $[(1-t)+t]^n=1$。当 $0\le t\le1$ 时，每个权重还都非负，曲线只能落在控制点的凸包里。

### Bézier 曲线的仿射不变性

伯恩斯坦基函数的权重之和为 1。设 $T(P)=AP+\mathbf b$ 是仿射变换，将控制点按这些权重组合，就有

$$
\begin{aligned}
\sum_i w_i T(P_i)
&=\sum_i w_i(AP_i+\mathbf b)\\
&=A\sum_i w_iP_i+\mathbf b\\
&=T\left(\sum_i w_iP_i\right)
\end{aligned}
$$

曲线的**仿射不变性**来自这个等式。把控制点平移一米，每个曲线点也恰好平移一米。缩放、旋转和错切也都可以只动控制点。

### 曲线连接处的连续性

用很多控制点画一条高次曲线，拖动其中一点会牵动很长一段。常用的做法是拼接低次曲线。对于两段参数范围都为 $[0,1]$ 的三次 Bézier 曲线，控制点分别是 $P_0,\ldots,P_3$ 和 $Q_0,\ldots,Q_3$。

- $C^0$ 连续只要求 $P_3=Q_0$，接缝处没有缺口。
- 非零切向量同向就能让接缝看起来平滑，叫作 $G^1$ 连续。沿曲线运动，速度大小仍可能突变。
- $C^1$ 连续还要求两侧一阶导数相同。三次曲线末端的导数为 $3(P_3-P_2)$，下一段起点的导数为 $3(Q_1-Q_0)$。

<figure>
  <img src="/images/game101/11-curves-surfaces/p38-continuity.png" width="1256" height="556" loading="lazy" alt="两段三次曲线在红色端点相接，左右两个相邻控制点到接点的距离相等">
  <figcaption>两段用时相等时，接点两边的控制柄共线、反向、等长，才能让速度也接上。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=38" target="_blank" rel="noopener noreferrer">第 11 讲 · p.38</a></figcaption>
</figure>

若接点两侧控制柄都长 2，两段在各自参数下的端点导数大小都是 6。第一段走 2 秒，第二段只走 1 秒，且各段参数随时间匀速变化，那么实际速度就从每秒 3 个单位跳到了 6 个。想让速度也连续，第二段的起始控制柄就得缩短到 1。第 21 讲做关键帧动画时，这个区别会真的出现在画面里。

[B 样条](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=40)让一个控制点只影响有限的参数区间。编辑一小段轮廓，不必牵动远处的形状。NURBS 又引入权重，可以精确表示圆弧等圆锥曲线。

### 双三次 Bézier 曲面

把 16 个控制点排成 $4\times4$。先固定 $u$，在每一行的四个控制点上做一次三次 Bézier 求值，得到四个点。再把它们当作一条新曲线的控制点，用 $v$ 求一次，便得到曲面上的 $S(u,v)$。

<div class="figure-grid">
<figure>
  <img src="/images/game101/11-curves-surfaces/p44-patch.png" width="736" height="728" loading="lazy" alt="黑色控制网下方是双三次 Bézier 曲面片">
  <figcaption>16 个控制点决定了这一整片曲面。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=44" target="_blank" rel="noopener noreferrer">第 11 讲 · p.44</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/11-curves-surfaces/p48-patchsample.png" width="984" height="436" loading="lazy" alt="四行曲线各取一个点，这些点又定义了一条蓝色曲线">
  <figcaption>固定一个参数，问题就退回到求一条曲线。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_11.pdf#page=48" target="_blank" rel="noopener noreferrer">第 11 讲 · p.48</a></figcaption>
</figure>
</div>

把两个方向的基函数分别记作 $B_i(u)$、$B_j(v)$，每个控制点的权重就是二者的乘积。先沿列算再沿行算，结果也一样。在两个偏导不共线的地方，$\partial_u S\times\partial_v S$ 就给出了法线方向。

现在可以把两种 UV 联系起来了。纹理映射用 $(u,v)$ 查 RGB，参数曲面用 $(u,v)$ 查 XYZ。若把一张脸的颜色和位置按同一套 UV 存下来，就可以在同一个像素读到鼻尖在哪里、它是什么颜色。

但沿着圆筒的接缝走一圈便会发现，二维图的最左列和最右列也可能连在一起。反过来，贴图里挨着的两块区域，也可能分别属于耳朵和脸颊。**XYZ 图存了位置，哪些像素有效、哪些点应该连成面，还得看参数化时留下的对应关系。**

## 第 12 讲 · 网格处理与阴影图

### Loop 细分与顶点更新

在三角形的三条边上各取一个中点，连起来，一个面变成四个面。如果四个小面仍在原来的平面上，几何轮廓就没有变。要从粗网格得到光滑的曲面，还要决定**新旧顶点下一步应该放在哪里**。

<figure>
  <img src="/images/game101/12-meshes-shadows/p15-loop.png" width="1328" height="716" loading="lazy" alt="同一张人脸由粗三角形网格经过两次 Loop 细分变得光滑">
  <figcaption>沿着额头和下巴看。棱角逐渐消失了，原网格没有记录的皱纹却不会自己长出来。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=15" target="_blank" rel="noopener noreferrer">第 12 讲 · p.15</a></figcaption>
</figure>

Loop 细分用于三角形网格。先只看网格内部，暂时不处理边界和要保留的折痕。

<div class="figure-grid">
<figure>
  <img src="/images/game101/12-meshes-shadows/p13-loopnew.png" width="556" height="692" loading="lazy" alt="两个三角形共用边 AB，对面的顶点分别是 C 和 D">
  <figcaption>新点除了看边的两个端点，还看相邻的两个面。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=13" target="_blank" rel="noopener noreferrer">第 12 讲 · p.13</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/12-meshes-shadows/p14-loopold.png" width="744" height="672" loading="lazy" alt="中心顶点与周围一圈六个顶点组成一环邻域">
  <figcaption>旧点也要更新，它的邻点数就是顶点的度数。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=14" target="_blank" rel="noopener noreferrer">第 12 讲 · p.14</a></figcaption>
</figure>
</div>

看共享边 $AB$。两侧三角形的另一个顶点分别为 $C,D$。新点取

$$
P_{\rm new}=\frac38(A+B)+\frac18(C+D)
$$

如果相邻两面形成一道折角，$C,D$ 就会把新点从边的中点拉开。对于原来的顶点 $P$，把一圈相邻顶点记为 $P_1,\ldots,P_n$，课件用的更新规则为

$$
\begin{aligned}
P'&=(1-nu)P+u\sum_{i=1}^nP_i\\
u&=\begin{cases}
3/16 & n=3\\
3/(8n)& n>3
\end{cases}
\end{aligned}
$$

当 $n=6$ 时，中心保留 $5/8$ 的权重，六个邻点各占 $1/16$。新点和旧点的权重都恰好加到 1。和 Bézier 曲线一样，把整张网格平移后再细分，结果也得跟着平移相同的量。

实现时，所有位置都要用**同一轮旧网格**计算，再一起写回。否则先更新左边还是右边，结果都会不一样。

### Catmull–Clark 细分

给每个旧面加一个面点，每条旧边加一个边点，把面点和四周的边点连起来。沿着一个旧顶点看，新的一块面由「旧顶点、边点、面点、边点」围成。于是三角形拆成三个四边形，五边形拆成五个四边形。

<figure>
  <img src="/images/game101/12-meshes-shadows/p18-catmull.png" width="836" height="844" loading="lazy" alt="四边形网格中四个紫色点的相邻边数与普通顶点不同">
  <figcaption>细分两轮后，面已经全是四边形，紫色顶点的度数仍不等于 4。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=18" target="_blank" rel="noopener noreferrer">第 12 讲 · p.18</a></figcaption>
</figure>

细分后所有面都变成了四边形，顶点仍然可能不规则。三角形产生的面点度数为 3，原来度数为 5 的顶点也仍然保留五条邻边。

面点取旧面各顶点的平均。内部边的边点取两个旧端点和相邻两个面点的平均。令 $F$ 为相邻面点的平均，$R$ 为相邻**旧边中点**的平均。对度数为 4 的内部顶点，

$$
P'=\frac{F+2R+P}{4}
$$

这里的 $R$ 要用原来两端的中点。若把刚算出的边点再用一次，相邻面的影响就重复算进去了。

### 网格简化与二次误差度量

脸颊上两个相邻的三角形近乎共面，少一条边影响很小。鼻尖周围的边也许更短，删掉却可能改变整个侧脸的轮廓。只按边长排序没有考虑这个区别。

一次[边折叠](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=25)把两个端点合成一个点，周围的面跟着改变。先回答新点应该放在哪里，再比较不同边的代价。

<figure>
  <img src="/images/game101/12-meshes-shadows/p26-quadric.png" width="992" height="412" loading="lazy" alt="折线局部用平均点或最小二次误差点替代，两个结果离原来直线的距离不同">
  <figcaption>左边直接取平均，右边希望新点尽量贴近原来的那些直线。在三维里，对应的约束来自相邻面的平面。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=26" target="_blank" rel="noopener noreferrer">第 12 讲 · p.26</a></figcaption>
</figure>

将原来相邻的平面写成 $\mathbf n_i\cdot\mathbf x+d_i=0$，其中法线都已归一化。括号里的量就是新点到平面的带符号距离。把距离平方再相加，得到**二次误差度量**（QEM）。

$$
E(\mathbf x)=\sum_i(\mathbf n_i\cdot\mathbf x+d_i)^2
$$

给每条候选边找一个误差尽量小的合并位置，优先折叠代价低、不会使网格翻面或破坏拓扑的边。折叠一次，邻域已经改变，附近边的代价也得更新。

把脸颊想成一小块平面。新点沿平面挪多远，误差都能是零。再看一道折痕，两侧平面相交，新点沿交线挪动仍能同时贴着两个面，横跨折痕就要付出代价。这也是为什么 **QEM 能区分平面和折痕，却不能单独保证轮廓、接缝和三角形质量。**

<figure>
  <img src="/images/game101/12-meshes-shadows/p9-regularize.png" width="1284" height="712" loading="lazy" alt="牛头两侧网格的面数相同，右边的三角形分布更均匀">
  <figcaption>没有增加面数，脸颊上细长的三角形已经少了很多。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=9" target="_blank" rel="noopener noreferrer">第 12 讲 · p.9</a></figcaption>
</figure>

这就是网格正则化的用处。面数大致不变时，也可以通过翻边、移动顶点等操作改善三角形的形状，方便后续插值和数值计算。

### 阴影图与光源可见性

桌面上的点 $P$ 能被相机看见，台灯和它之间却隔着一本书。把灯当作另一台相机，就能用深度测试找出灯最先照到的表面。

1. 从光源出发渲染，记录每个采样位置最先看到的深度，得到阴影图（shadow map）。
2. 从相机出发找到可见点 $P$。把 $P$ 变换到**光源的裁剪空间**，做齐次除法和坐标映射，得到查表位置和光源视角下的深度。
3. 若深度随距离增大，且 $z_L(P)>D_L(u,v)+\varepsilon$，说明沿这条光线还有更近的表面，$P$ 收不到这盏灯的直射光。

<div class="figure-grid">
<figure>
  <img src="/images/game101/12-meshes-shadows/p36-lit.png" width="716" height="688" loading="lazy" alt="相机看到的表面点也恰好是光源沿橙色射线看到的第一个交点">
  <figcaption>橙线两端之间没有遮挡。两次得到的光源深度一致。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=36" target="_blank" rel="noopener noreferrer">第 12 讲 · p.36</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/12-meshes-shadows/p37-blocked.png" width="716" height="688" loading="lazy" alt="从光源到相机可见点的红线先穿过另一块表面">
  <figcaption>沿红线往下看，先碰到的点更近，下方的点落在阴影里。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=37" target="_blank" rel="noopener noreferrer">第 12 讲 · p.37</a></figcaption>
</figure>
</div>

假设在光源的深度图里，书的深度是 0.3，桌面点 $P$ 的深度是 0.7。沿同一条光线，先经过书，桌面就落在阴影里。

**比较的两个深度都来自光源视角。** 移动相机时，桌面上的点在相机空间的深度会变。只要台灯、书和桌子的相对位置没变，这个点的受光情况就不变。

阴影图分辨率有限，一个纹素代表一小块斜面。查询点和记录点稍有偏差，就可能把表面自己当成遮挡物。加一点深度偏移能缓解自遮挡。偏移过大，影子又会离开物体的底部。

### 面光源、本影与半影

<figure>
  <img src="/images/game101/12-meshes-shadows/p46-penumbra.png" width="1320" height="732" loading="lazy" alt="点光源和面光源下的物体投影，以及本影、半影的形成示意">
  <figcaption>从半影里的一个点望回去，光源只露出一部分。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_12.pdf#page=46" target="_blank" rel="noopener noreferrer">第 12 讲 · p.46</a></figcaption>
</figure>

一个点光源要么看得见，要么被挡住。面光源有面积，桌面上一点可能只看得见灯管的左半截。离遮挡物很近时，可见比例变化得快，阴影边缘清楚。遮挡物离桌面越远，半影通常就越宽。把一张硬阴影图统一模糊，很难同时表现接触处的锐利和远处的柔和。

## 第 13 讲 · 光线追踪（基本原理）

### 从像素中心构造主光线

光栅化从三角形出发，看它盖住哪些采样点。现在固定一个采样点，问穿过它的视线最先遇到哪个三角形。沿着光传播的反方向，从相机往场景里找，就得到了**光线投射**（ray casting）的思路。

<figure>
  <img src="/images/game101/13-ray-tracing/p12-primary.png" width="1056" height="760" loading="lazy" alt="针孔相机经过成像面上一点发出射线，射线命中球体，交点再朝光源检查遮挡">
  <figcaption>从眼睛到球面，确定相机看见谁。从球面到灯，确定这盏灯能否照到它。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=12" target="_blank" rel="noopener noreferrer">第 13 讲 · p.12</a></figcaption>
</figure>

还是那块 $8\times8$ 的屏幕，像素中心 $p=(3.5,3.5)$。反过来做视口变换，得到的 NDC 横纵坐标都是 $3.5/4-1=-1/8$。近平面距离为 1，视场角为 $90^\circ$，所以视线穿过相机空间的 $(-1/8,-1/8,-1)$。

用原点 $\mathbf o$、方向 $\mathbf d$ 和参数 $t$ 表示射线。

$$
\mathbf r(t)=\mathbf o+t\mathbf d,\qquad t\ge 0
$$

在这个例子里 $\mathbf o=\mathbf 0$。为了方便验算，先不把 $\mathbf d=(-1/8,-1/8,-1)$ 归一化。现在 $t$ 恰好等于轴向深度。若把方向归一化，$t$ 才是沿光线走过的实际距离。

相机空间里的三个顶点是 $A=(-1,-1,-2)$、$B=(3,-3,-6)$ 和 $C=(-1,1,-2)$。两条边的叉积为 $(8,0,8)$，平面的法线可以取 $(1,0,1)$。平面经过 A，方程为 $x+z=-3$。把光线代进去，解得

$$
-\frac t8-t=-3\quad\Rightarrow\quad t=\frac83
$$

交点为 $(-1/3,-1/3,-8/3)$。落在平面上还不够，要检查它是否也落在三条边之间。把交点写成 $A+u(B-A)+v(C-A)$，比较前两个分量。

$$
\begin{aligned}
-1/3&=-1+4u\\
-1/3&=-1-2u+2v
\end{aligned}
$$

解得 $u=1/6$、$v=1/2$、$1-u-v=1/3$。三个权重均非负，交点确实在三角形内。光线求交直接在三维空间里算出的权重 $(1/3,1/6,1/2)$，与光栅化时对屏幕权重 $(1/4,3/8,3/8)$ 做透视校正的结果一致。

### Whitted 式递归光线追踪

主光线给出相机能看到的第一个表面点。若这块表面光滑得像镜子，还要沿反射方向查询场景。比如杯子里映出的窗户即使位于相机画面之外，反射光线也能找到它。

<figure>
  <img src="/images/game101/13-ray-tracing/p18-recursive.png" width="1160" height="688" loading="lazy" alt="主光线命中球后分出反射光线和折射光线，多个交点分别向灯发出阴影光线">
  <figcaption>蓝线继续寻找其他表面的贡献，虚线只需要查清通往光源的那一段有没有被挡住。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=18" target="_blank" rel="noopener noreferrer">第 13 讲 · p.18</a></figcaption>
</figure>

Whitted 风格的递归光线追踪会在交点计算局部光照，再沿理想镜面反射和折射方向继续追踪。几种射线承担的任务不同。

- **主光线**找相机首先看见的表面。
- **阴影光线**判断交点和光源之间的可见性。灯后面的墙不会挡住灯。
- **次级光线**查询反射、折射方向的入射光。两条路径的贡献取决于材质和角度，通常不能各取一半。

光栅化也能配合阴影图、环境贴图和预计算光照表现这些效果。光线追踪的方便之处在于，从场景中任意一点朝任意方向找最近表面，都能复用同一种求交操作。

### 射线与球面、平面和三角形求交

**球面。** 对球心 $\mathbf c$、半径 $R$ 的球，把射线代入隐式方程 $\|\mathbf o+t\mathbf d-\mathbf c\|^2=R^2$，就得到关于 $t$ 的一元二次方程。如果相机在球内，两个根一正一负，前方的根对应出射点。一般要从允许的射线区间里选最近的有效根。

**平面。** 平面经过 $P_0$，法线为 $\mathbf n$。交点到 $P_0$ 的向量一定和法线垂直，于是

$$
\begin{aligned}
(\mathbf o+t\mathbf d-P_0)\cdot\mathbf n&=0\\
t&=\frac{(P_0-\mathbf o)\cdot\mathbf n}
{\mathbf d\cdot\mathbf n}
\end{aligned}
$$

<figure>
  <img src="/images/game101/13-ray-tracing/p28-plane.png" width="556" height="484" loading="lazy" alt="光线方向 d 与平面法线 N，射线在平面上命中一点">
  <figcaption>分母量的是每走一个参数单位，沿法线方向能靠近平面多少。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=28" target="_blank" rel="noopener noreferrer">第 13 讲 · p.28</a></figcaption>
</figure>

分母为零时，光线平行于平面或整条光线都在平面内，没有唯一的交点。分母很小时，交点对数值误差也会很敏感。

**三角形。** 先求所在平面的交点再做内外测试可行。另一种办法是像刚才算例那样，同时解出 $t,u,v$。

$$
\begin{aligned}
\mathbf o+t\mathbf d
&= A+u(B-A)\\
&\quad+v(C-A)
\end{aligned}
$$

[Möller–Trumbore 算法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=29)由这个方程直接求出 $t,u,v$。检查 $u\ge0,\ v\ge0,\ u+v\le1$ 和 $t$ 的有效范围，就能判断是否命中三角形。命中后，重心坐标 $(1-u-v,u,v)$ 还能用来插值法线和 UV。

查阴影也要做射线求交，只是这次得给 $t$ 规定上限。若起点为 $P$，点光源在 $L$，方向取 $L-P$，走到灯时 $t=1$。若先把方向归一化，上限就变成了 $\|L-P\|$。改变方向向量的长度时，上限也得跟着换算，否则可能漏掉遮挡物，或把灯后面的物体算进去。

### 射线法判断内外

对于封闭、没有自交的网格，从待测点向足够远的外部发一条射线。每真正穿过一次表面，内外状态就翻转一次。终点在外部，穿过奇数次说明起点在里面，偶数次说明起点在外面。

如果刚好打到两个三角形的共享边，同一次穿越可能被记两次。擦过一个顶点也未必改变内外状态。实现时应统一处理边界，或换一个避开退化情况的方向。网格本身如果没封口，就未必有明确的内部。

### 轴对齐包围盒的相交区间

一条光线对所有三角形逐一求交太贵。先把一批三角形装进一个轴对齐包围盒（AABB）。连盒子也碰不到，就可以整批跳过。盒子和光线相交则只说明**有必要继续查**。

<figure>
  <img src="/images/game101/13-ray-tracing/p37-slabs.png" width="1480" height="672" loading="lazy" alt="分别求射线落在横向和纵向区间里的参数范围，再取两个区间的交集">
  <figcaption>左右两条边界限制 x，上下两条限制 y。只有两段红线重叠时，光线才真的在盒内。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_13.pdf#page=37" target="_blank" rel="noopener noreferrer">第 13 讲 · p.37</a></figcaption>
</figure>

例如光线在 $t\in[1,5]$ 时满足 $x$ 的限制，在 $[3,7]$ 时满足 $y$ 的限制，在 $[2,4]$ 时满足 $z$ 的限制。等到 $t=3$ 才三项同时满足，走过 $t=4$ 就已经有一项不满足了。

$$
\begin{aligned}
t_{\rm enter}&=\max(t_x^-,t_y^-,t_z^-)\\
t_{\rm exit}&=\min(t_x^+,t_y^+,t_z^+)
\end{aligned}
$$

其中 $t_x^-,t_x^+$ 是光线与两侧平面相交参数中较小和较大的那个。若 $d_x<0$，先碰到的反而是 $x$ 较大的平面。若 $d_x=0$，看原点是否落在这两平面之间即可。落在外面便不相交，落在里面则这一轴不限制 $t$。

还要把得到的区间与射线本身的有效区间取交集。对从 $t=0$ 开始的射线，检查 $t_{\rm exit}\ge\max(t_{\rm enter},0)$。从盒内出发时，进入时间可以是负数。**相等的情形也要保留。** 像墙面这样完全平行于坐标平面的三角形，包围盒沿某一轴的厚度可能恰好为零。

## 第 14 讲 · 光线追踪（加速结构）

一个包围盒可以一次排除一组图元。射线进入场景的大包围盒之后，还可以继续细分，缩小需要精确求交的范围。

### 均匀网格

先把场景的包围盒划成相同大小的格子，在每个格子里记录与它相交的物体。追踪射线时，从进入的第一个格子开始，沿射线依次走到下一个格子。

<figure>
  <img src="/images/game101/14-acceleration/p9-uniform.png" width="840" height="768" loading="lazy" alt="一条射线按顺序穿过蓝色网格，在其中一个格子里命中圆">
  <figcaption>遇到含物体的格子只说明要检查那个物体。红点才是真正的交点。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=9" target="_blank" rel="noopener noreferrer">第 14 讲 · p.9</a></figcaption>
</figure>

这里有一个细节。一个大三角形可能横跨许多格子。在当前格子里查到它，算出的交点却可能落在很远的另一个格子。要等最近命中不晚于下一次跨越格子边界，才知道后面的格子不可能提供更近的答案。

格子太大，每格仍有大量三角形。格子太小，光线要穿过很多空格子，同一物体也可能被记录许多次。[课上的「体育场里放茶壶」](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=14)恰好把这两种代价放在一起。为表现茶壶上的细节，整个体育场都得按茶壶的尺度切格子。

### 空间划分与物体划分

<figure>
  <img src="/images/game101/14-acceleration/p16-kd.png" width="1352" height="588" loading="lazy" alt="相同的一组圆分别用规则递归划分、轴对齐二分和任意方向的直线切开">
  <figcaption>左图每次把二维区域分成四份，中间每次选一个轴切一刀，右边的切线可以倾斜。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=16" target="_blank" rel="noopener noreferrer">第 14 讲 · p.16</a></figcaption>
</figure>

空间划分可以只在物体密集的地方继续细分。四叉树推广到三维是八叉树（Octree）。KD 树每次选一个坐标轴和切分位置，把区域一分为二。BSP 树允许使用任意方向的平面。射线先经过哪片区域，可以根据切分平面判断。

如果一片三角形跨过切分平面，左右两边可能都要存它的引用。换个思路，把三角形分成几组，再给每组算包围盒，就得到了**层次包围盒**（Bounding Volume Hierarchy，BVH）。

<figure>
  <img src="/images/game101/14-acceleration/p33-bvh.png" width="1432" height="632" loading="lazy" alt="四组不同颜色的三角形分别装进包围盒，右边的二叉树记录层次">
  <figcaption>看左边的红、蓝两组。盒子允许重叠，三角形本身仍然各归一组。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=33" target="_blank" rel="noopener noreferrer">第 14 讲 · p.33</a></figcaption>
</figure>

| 比较项 | KD 树 | BVH |
| --- | --- | --- |
| 划分对象 | 当前空间区域 | 当前图元集合 |
| 两个子区域 | 内部不重叠 | 包围盒允许重叠 |
| 跨界的大三角形 | 可能在两个子树里出现 | 通常只分给一个子树 |
| 遍历依据 | 射线和切分平面的关系 | 射线与子包围盒的相交区间 |

只看重复引用，很容易低估 KD 树。它的子区域内部不重叠，光线经过各个区域的顺序很清楚。BVH 省去了跨界图元的重复引用，代价是左右盒子都可能被射线碰到。两种结构把额外的工作放在了不同地方。

### BVH 的构建与遍历

课上的构建方法是选包围盒最长的一轴，按三角形重心在该轴上的坐标排序，从中间分成两组。对子组重复，直到叶子里只剩很少的图元。按中位数分能让两边数量相近，却未必让盒子之间的重叠最小。

假设一条射线进入左、右盒子的参数分别为 2 和 4。先去左边找到一个交点，$t=7$。右边仍然可能有一个 $t=5$ 的交点，不能直接返回。若左边找到的是 $t=3$，就可以跳过右边了，射线走到 4 才有机会碰到它。

所以找最近交点时，可以用当前最小的 $t$ 不断缩短待查区间。对通向点光源的阴影射线，只关心这段路上有没有不透明遮挡，找到任意一个有效遮挡就能停。

### 辐射通量、立体角与辐射强度

射线与几何求交给出光路上的位置。描述沿着这条路径传输的能量，还需要区分光源发出的总功率、发光方向和接收面积。

<figure>
  <img src="/images/game101/14-acceleration/p45-measures.png" width="1308" height="748" loading="lazy" alt="光从一点向四周发出、落到一块表面、沿一束细窄方向传播">
  <figcaption>第一幅固定光源看方向，第二幅固定受光面看总量，第三幅还要分清光从哪里来。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=45" target="_blank" rel="noopener noreferrer">第 14 讲 · p.45</a></figcaption>
</figure>

一秒钟通过多少能量，叫作**辐射通量** $\Phi$，单位是瓦，$1\,\mathrm W=1\,\mathrm J/\mathrm s$。把光源放在球心，想知道有多少功率落到球面上的一小片区域，就需要用**立体角**来量这块范围。

同一个圆锥在半径 $r$ 的球面上截出面积 $A$。半径加倍，面积变成四倍，所以 $A/r^2$ 与球的大小无关。这就是立体角，单位为球面度（sr）。整个球有 $4\pi$，半球有 $2\pi$。

<figure>
  <img src="/images/game101/14-acceleration/p49-solidangle.png" width="824" height="808" loading="lazy" alt="球面上一小块区域沿经线和纬线的两条边长不同">
  <figcaption>越靠近极点，纬线圈越小。相同的方位角变化对应的实际弧长也越短。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_14.pdf#page=49" target="_blank" rel="noopener noreferrer">第 14 讲 · p.49</a></figcaption>
</figure>

这里的极角 $\theta$ 从北极往下量，方位角 $\phi$ 绕着竖轴转。极角方向的边长是 $r\,\mathrm d\theta$，沿纬线的边长是 $r\sin\theta\,\mathrm d\phi$。相乘再除以 $r^2$，得到

$$
\mathrm d\omega=\sin\theta\,\mathrm d\theta\,\mathrm d\phi
$$

单位立体角内的辐射通量叫作**辐射强度**，$I=\mathrm d\Phi/\mathrm d\omega$。各向均匀的点光源有 $I=\Phi/(4\pi)$。把接收面往远处移，光源朝这个方向发出的强度没变，变小的是同一小块接收面能截获的功率。

## 第 15 讲 · 辐射度量学、渲染方程与全局光照

### 辐照度与辐亮度

让相机正对一块均匀发光的屏幕，保持焦距和曝光不变，退到两倍远。屏幕在照片里的宽高各减半，覆盖的像素数只剩约四分之一。只要中心像素对应的视野仍完全落在屏幕内部，中心像素的读数却几乎没变。要解释这个现象，需要区分几种光学量。

| 物理量 | 定义 | 单位 |
| --- | --- | --- |
| 辐射通量 $\Phi$（flux） | 每秒传递多少能量 | $\mathrm W$ |
| 辐射强度 $I$（intensity） | 光源向单位立体角发出多少功率 | $\mathrm{W/sr}$ |
| 辐照度 $E$（irradiance） | 单位表面积收到多少功率 | $\mathrm{W/m^2}$ |
| 辐亮度 $L$（radiance） | 沿某方向，每单位投影面积、每单位立体角传递多少功率 | $\mathrm{W/(m^2\,sr)}$ |

一小块面积 $\mathrm dA$ 距离点光源 $r$，法线和指向光源的方向夹角为 $\theta$。从灯看过去，它正对灯的投影面积是 $\cos\theta\,\mathrm dA$，占据的立体角约为这个面积除以 $r^2$。假设正面受光且没有遮挡，

$$
\begin{aligned}
\mathrm d\Phi&=I\,\mathrm d\omega\\
&=I\frac{\cos\theta\,\mathrm dA}{r^2}\\
E&=\frac{\mathrm d\Phi}{\mathrm dA}
=\frac{I\cos\theta}{r^2}
\end{aligned}
$$

上式描述**落到接收面上的辐照度**。在均匀、无吸收、无散射也不发光的介质中，沿直线传播的辐亮度保持不变。远处的屏幕占据的立体角变小，因而对接收面总辐照度的贡献变小。沿着仍然指向屏幕内部的那条光线看去，$L$ 却没有变。

### 从方向分布到总辐照度

假设两盏灯分别放在桌子的左、右两边，每次只开一盏，调到桌面中心那一小块区域收到的功率相等。对一张白纸，两次看起来可能差不多。换成镜子，在同一位置看，一次可能正好看见灯，另一次却一片暗。

<figure>
  <img src="/images/game101/15-radiometry/p19-radiance.png" width="736" height="480" loading="lazy" alt="表面上一点的单位半球，某一小束入射方向在表面法线方向有余弦投影">
  <figcaption>辐亮度还区分图中的每一个方向，辐照度把整个上半球的贡献加在了一起。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=19" target="_blank" rel="noopener noreferrer">第 15 讲 · p.19</a></figcaption>
</figure>

记 $\omega_i$ 为从表面点 $p$ **指向来光处**的单位方向，$\theta_i$ 为它与法线的夹角。沿着这个方向看，面积 $\mathrm dA$ 投影到垂直于光束的平面上，只剩 $\cos\theta_i\,\mathrm dA$。把这小束入射光的功率除以投影面积，再除以它占据的立体角，就得到入射辐亮度。

$$
L_i=\frac{\mathrm d^2\Phi}{\cos\theta_i\,\mathrm dA\,\mathrm d\omega_i}
$$

要求表面总共收到多少光，就把刚才除掉的立体角和余弦乘回来，得到这一小束光对单位表面积的贡献。再把整个上半球 $\Omega^+$ 的贡献加起来。

$$
\begin{aligned}
\mathrm dE_i&=L_i(p,\omega_i)\cos\theta_i\,\mathrm d\omega_i\\
E(p)&=\int_{\Omega^+}L_i(p,\omega_i)\cos\theta_i\,\mathrm d\omega_i
\end{aligned}
$$

积分把不同方向的贡献合成一个 $E$，同时也丢掉了灯在哪一边的信息。有了 $E$，可以算理想漫反射的出射光。若桌面是镜子，还得在积分之前就决定每个方向有多少光能反到眼睛里。

### 双向反射分布函数（BRDF）

让一个很小的方向范围照亮表面，测量朝 $\omega_o$ 方向的出射辐亮度增加了多少。把这份增量除以刚刚施加的辐照度增量，就得到**双向反射分布函数**（BRDF）。

$$
f_r(p,\omega_i,\omega_o)
=\frac{\mathrm dL_o(p,\omega_o)}{\mathrm dE_i(p,\omega_i)}
$$

<figure>
  <img src="/images/game101/15-radiometry/p22-brdf.png" width="868" height="496" loading="lazy" alt="光从右上方到达表面，一部分反射到左上方，两条线都与法线形成夹角">
  <figcaption>右侧箭头画的是光的传播方向。公式里用的入射方向从表面指向光源，恰好和这支箭头相反。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=22" target="_blank" rel="noopener noreferrer">第 15 讲 · p.22</a></figcaption>
</figure>

BRDF 的单位是 $\mathrm{sr}^{-1}$。它表示单位入射辐照度在一个出射方向上的响应。某个方向的数值可以大于 1，判断是否守恒，要把所有出射方向的能量加起来。

### 理想漫反射的归一化

理想漫反射向各个方向的出射辐亮度相同。设 BRDF 是常数 $c$，反照率 $\rho$ 表示入射功率中被反射出去的比例。计算反射总功率时，每个方向上的投影面积不同，要乘 $\cos\theta_o$。

$$
\begin{aligned}
\rho
&=c\int_{\Omega^+}\cos\theta_o\,\mathrm d\omega_o\\
&=2\pi c\int_0^{\pi/2}
\cos\theta\sin\theta\,\mathrm d\theta\\
&=2\pi c\cdot\tfrac12=c\pi
\end{aligned}
$$

绕法线转一圈给出 $2\pi$，从法线扫到切平面又给出 $1/2$。于是 $f_r=\rho/\pi$，$L_o=\rho E/\pi$。这里的 $\pi$ 来自余弦加权后的立体角。若所有入射方向上的辐亮度都是 $L$，就有 $E=\pi L$，表面反射的辐亮度恰好为 $\rho L$。

### 渲染方程与递归光传输

把每个方向贡献的 $\mathrm dL_o$ 加起来，就是反射方程。如果表面自己也发光，再加上自发光项 $L_e$。固定表面点 $p$ 和出射方向 $\omega_o$，把它们从记号里省去，就得到了**渲染方程**。

$$
L_o=L_e+\int_{\Omega^+} f_r\,L_i\cos\theta_i\,\mathrm d\omega_i
$$

从右往左读这三个相乘的量。固定一小束方向，$L_i\cos\theta_i\,\mathrm d\omega_i$ 是它带来的辐照度。乘上针对这对方向的 $f_r$，就得到它对眼前亮度的贡献。再把所有来光方向加起来。这里先只考虑光在同一点入射和出射的表面反射。

式子右边最难得到的量是 $L_i$。从墙脚沿着 $\omega_i$ 看过去，第一个交点落在了红地毯上。没有参与介质时，沿这一方向到达墙脚的光，正是地毯朝墙脚送出的光。

$$
L_i(p,\omega_i)=L_o(q,-\omega_i)
$$

现在要计算地毯上 $q$ 点的出射光，又得在那儿写一遍同样的方程。遮挡也在这里起作用。若墙和地毯之间插了一块木板，找到的第一个交点就换了。若射线什么也没碰到，就去查环境光。

<div class="figure-grid">
<figure>
  <img src="/images/game101/15-radiometry/p37-direct.png" width="1488" height="956" loading="lazy" alt="只有直接照明的庭院，拱廊下方的墙壁和天花板几乎全黑">
  <figcaption>只算直射光。注意右边标出的 p 点。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=37" target="_blank" rel="noopener noreferrer">第 15 讲 · p.37</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/15-radiometry/p42-global.png" width="1488" height="956" loading="lazy" alt="累计多次反射后的同一个庭院，拱廊里能看清墙上的画">
  <figcaption>允许光在场景里多走几段，拱廊里也能收到光。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_15.pdf#page=42" target="_blank" rel="noopener noreferrer">第 15 讲 · p.42</a></figcaption>
</figure>
</div>

把一次反射和传播写成算子 $K$，就能把上面的递归展开。这里用 $L_e$ 表示发射项，避免和辐照度 $E$ 混淆。

$$
\begin{aligned}
L&=L_e+KL\\
&=L_e+KL_e+K^2L_e+\cdots
\end{aligned}
$$

直接看灯是 $L_e$，灯照亮墙再到眼睛是 $KL_e$，灯先照地毯、地毯再照墙是 $K^2L_e$。把红地毯换成蓝地毯，墙的材质参数没变，它从地面方向收到的光却会变。墙脚的颜色由整条路径上的反射共同决定。

## 第 16 讲 · 蒙特卡洛积分与路径追踪

### 蒙特卡洛估计与采样密度

假设两束光的贡献分别为 2 和 8，预算只够随机查询其中一束。等概率选择时，直接对抽到的值取平均，结果会趋近于 5，实际要求的和是 10。将抽到的值除以选中概率，每次就会得到 4 或 16，期望为 10。

若分别按 0.2 和 0.8 的概率选择，两种结果为 $2/0.2$ 和 $8/0.8$，恰好都是 10。**选择不同的采样分布，可以在保持期望不变的同时改变估计的方差。**

连续情形把求和换成积分，把概率换成概率密度。令 $X$ 服从密度 $p$，在 $f$ 非零的区域要有采样机会。根据期望的定义，

$$
\begin{aligned}
\mathbb E\left[\frac{f(X)}{p(X)}\right]
&=\int \frac{f(x)}{p(x)}p(x)\,\mathrm dx\\
&=\int f(x)\,\mathrm dx
\end{aligned}
$$

实际计算时，抽取 $N$ 个样本，取 $f(X_i)/p(X_i)$ 的平均。这就是蒙特卡洛积分。若在 $[a,b]$ 上均匀采样，$p=1/(b-a)$，结果就是区间长度乘平均高度。

例如只看 $[0,0.2]$。均匀分布的密度为 5，大于 1。落在前 $0.01$ 这段里的概率是 $5\times0.01=0.05$。后面在小面积光源上采样，算到很大的概率密度时，也可以这样检查。

前面第二种抽法暗含了答案。真实场景还不知道哪边贡献大，但我们至少知道灯在哪里、材质倾向往哪边反射。让采样密度贴近被积函数的大小，就是**重要性采样**的出发点。

### 半球采样与反射积分

省去自发光项，把反射方程里的被积函数写成 $f_rL_i\cos\theta$。从上半球按立体角密度 $p_\omega$ 选一个方向，沿它发出一条射线。这个样本给出的估计为

$$
\widehat L_r=
\frac{f_r L_i\cos\theta}{p_\omega(\omega)}
$$

半球均匀采样时 $p_\omega=1/(2\pi)$。这里的「均匀」指相同立体角被选中的概率相同。直接把极角和方位角都取成均匀随机数，会把太多样本挤到极点附近。

拿靠近法线的前 $60^\circ$ 做一次检查。从 $0$ 到 $60^\circ$ 占极角范围的三分之二，但用第 14 讲的 $\sin\theta$ 加权，它只占半球立体角的 $1-\cos60^\circ=1/2$。**均匀抽极角**会让三分之二的样本落在这里，**均匀抽方向**应该只落一半。

### 余弦加权采样

想象一块反照率为 $\rho$ 的白板，整个上半球的入射辐亮度都是 $L$。根据上一讲，正确答案是 $\rho L$。

均匀采样时，单个样本给出 $2\rho L\cos\theta$。从法线附近取样几乎得到两倍的答案，贴近地平线取样又几乎是零。如果改用 $p_\omega=\cos\theta/\pi$，

$$
\frac{(\rho/\pi)L\cos\theta}{\cos\theta/\pi}
=\rho L
$$

这个特例每一次都能算对。实际场景里的 $L_i$ 随方向和遮挡变化，仍会有噪声。不过我们已经消除了由余弦项本身带来的那部分波动。

### 路径追踪与采样方差

Whitted 式追踪遇到镜面，沿反射方向找就够了。可一面粗糙的墙也能被地毯照亮，漏掉漫反射之间的光路，墙脚就不会泛红。只沿一个固定方向追下去，还会漏掉磨砂金属反射的一大片环境。

刚才的 $L_i$ 仍然未知。如果射线落到另一个物体上，就在新交点继续估计出射光。这样，磨砂物体可以照亮其他表面，镜面以外的方向也可能有贡献。

<div class="figure-grid">
<figure>
  <img src="/images/game101/16-path-tracing/p27-branching.png" width="1316" height="592" loading="lazy" alt="每个表面交点向许多方向发射光线，下一次反射继续分叉">
  <figcaption>每次分出 100 条，三次就有一百万条。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=27" target="_blank" rel="noopener noreferrer">第 16 讲 · p.27</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/16-path-tracing/p29-paths.png" width="1080" height="468" loading="lazy" alt="多条穿过同一像素的独立路径在物体表面选择不同的反射方向">
  <figcaption>每条路径只选一个方向继续走，重复生成许多条路径。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=29" target="_blank" rel="noopener noreferrer">第 16 讲 · p.29</a></figcaption>
</figure>
</div>

把半球积分里的入射光 $L_i$ 换成下一个交点的出射光，再对下一次反射也抽一个方向。每多走一步，路径的权重就多乘一个 $f_r\cos\theta/p_\omega$。到达灯时，用沿途累积的权重乘上灯的辐亮度。反复生成许多条这样的路径，再取平均。

拿刚才的余弦采样验算。经过理想漫反射表面时，权重每次恰好乘上反照率 $\rho$。一条路径从相机出发，经反照率为 0.8 的墙、0.5 的地毯，最后碰到辐亮度为 10 的灯。在这个颜色通道上，它贡献 $0.8\times0.5\times10=4$。这只是一条路径的样本值，还有许多路径根本碰不到灯。

每个像素的样本数称为 SPP（samples per pixel）。对独立同分布、方差有限的样本，平均值的标准差随 $1/\sqrt N$ 下降。要让噪声的典型幅度减半，样本数得从 16 加到 64。如果主光线总穿过像素中心，增加 SPP 只会减小光路采样的噪声。要减轻物体边缘的锯齿，还得改变像素内的采样位置。

### 俄罗斯轮盘赌与无偏终止

只算三次反射，相当于把渲染方程展开式后面的正贡献全部删掉。即使每个像素再采一百万次，少掉的光也回不来。这里需要区分**噪声**和**偏差**。

俄罗斯轮盘赌（Russian roulette）让路径以概率 $q$ 继续，继续时把尚未计算的后续贡献乘 $1/q$，否则这部分返回零。假设后续原本能贡献 4，取 $q=0.8$，平均就有

$$
0.8\times 5+0.2\times0=4
$$

已经算出的直接光不必一起赌掉。假设前面已经算到 3，后面还有刚才的 4。存活时返回 $3+5=8$，终止时也要返回 3，期望才是 7。单条路径的波动变大了，平均路径长度却可以缩短。

### 直接光源采样

<figure>
  <img src="/images/game101/16-path-tracing/p38-smalllight.png" width="1424" height="388" loading="lazy" alt="同样的半球采样方式下，面光源越小，能打中它的随机方向越少">
  <figcaption>把灯缩小，半球上的大多数方向都会错过它。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=38" target="_blank" rel="noopener noreferrer">第 16 讲 · p.38</a></figcaption>
</figure>

一盏小而亮的灯可能贡献了房间里绝大多数光。均匀抽方向，大多数时候打不中，偶尔打中又特别亮。既然知道灯的位置，可以直接在灯面上选一个点 $y$，从着色点 $x$ 连过去，再发一条阴影射线检查中间是否有遮挡。这一步常叫**直接光采样**或 next event estimation。

渲染方程对立体角积分，在灯面上选点得到的却是相对于面积的概率密度。要把样本代入积分，先要统一这两个量的度量。

<figure>
  <img src="/images/game101/16-path-tracing/p40-jacobian.png" width="1432" height="608" loading="lazy" alt="灯面微元在着色点的单位球上投影，距离和发光面倾角共同决定立体角">
  <figcaption>把面积投影到垂直于连线的平面上，再除以距离平方。图中的 θ′ 在灯那一端。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=40" target="_blank" rel="noopener noreferrer">第 16 讲 · p.40</a></figcaption>
</figure>

记两点距离为 $r$。在接收点 $x$，用法线和指向灯的方向量出 $\theta_x$。在灯上选中的点 $y$，用灯的法线和指回 $x$ 的方向量出 $\theta_y$。以下只考虑两端余弦都为正的情形。对单面反射、单面发光的模型，只要其中一端背对另一端，贡献就为零。灯上小块面积 $\mathrm dA_y$ 对应的立体角为

$$
\mathrm d\omega_x=\frac{\cos\theta_y}{r^2}\,\mathrm dA_y
$$

同一次采样，落在这块面积上的概率和落在对应方向范围内的概率应当相等。所以 $p_A\,\mathrm dA_y=p_\omega\,\mathrm d\omega_x$，换算后是

$$
p_\omega=p_A\frac{r^2}{\cos\theta_y}
$$

把它代入本讲开头的单样本估计，再用 $V(x,y)$ 表示两点是否互相可见，就得到

$$
\begin{aligned}
\widehat L_{\rm dir}&=
\frac{L_e(y\to x)\,f_r\,V(x,y)}{p_A(y)}\\
&\quad\cdot\frac{\cos\theta_x\cos\theta_y}{r^2}
\end{aligned}
$$

两个余弦来自不同地方。一个决定接收面能截住多少光，另一个决定灯在接收点看来有多大。若均匀采样面积为 $A$ 的一盏灯，$p_A=1/A$。如果先以概率 $p_j$ 挑中第 $j$ 盏灯，再在灯面上均匀选点，分母就要用联合密度 $p_j/A_j$。漏掉选灯这一步，场景中多加一盏灯，渲染出来的平均亮度就可能不对。

从相机经过桌面再到灯，既可以在桌面直接采样灯上的点，也可以随机选一个反射方向恰好打中灯。若把两种估计的完整贡献直接相加，同一条光路就会计算两次。[课件的简化算法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_16.pdf#page=43)在普通反射表面单独估计直接光，让随机延续的分支负责间接光。相机直接看到光源时，仍须保留光源的自发光。

## 第 17 讲 · 材质与外观

### 材质与反射方向

同一盏长条灯放在三块表面前。白纸上能看到亮度变化，磨砂金属上有一片模糊的亮带，镜子里能看清灯管的轮廓。三者对同一组入射方向的处理方式不同。

- 理想漫反射把各个方向来的光按余弦加权汇总，出射辐亮度不随观察方向改变。
- 有光泽的表面（glossy）把许多能量集中到镜面方向附近，离这个方向越远，通常贡献越小。
- 理想镜面只把一个特定入射方向的光反到眼睛里。此时在整个半球上连续地随机挑方向，恰好挑中它的概率为零。需要直接算出那个方向。

描述同一点的表面反射，只需给定 BRDF。若光线能穿过界面，或从一处皮肤进入、从附近另一处出来，还要描述透射和内部散射。

### 镜面反射、折射和全反射

沿用第 7 讲的方向约定，$\omega_i$ 从表面指向来光处。把它分解为沿法线和切平面的两个分量。镜面反射保留法向分量、反转切向分量，所以

$$
\omega_o=2(\mathbf n\cdot\omega_i)\mathbf n-\omega_i
$$

若用沿传播方向指向表面的射线方向 $\mathbf d=-\omega_i$，反射方向就写成 $\mathbf d-2(\mathbf d\cdot\mathbf n)\mathbf n$。正入射时，代入 $\mathbf d=-\mathbf n$，反射方向恰好是 $+\mathbf n$。

折射方向由斯涅尔定律决定，两个角都从界面法线量起。

$$
\eta_i\sin\theta_i=\eta_t\sin\theta_t
$$

从水中看向空气，取折射率 $1.33$ 和 $1$。入射角增大到 $\arcsin(1/1.33)\approx48.8^\circ$ 时，折射光已经贴着水面。再大一点，公式要求 $\sin\theta_t>1$，没有实数折射方向，发生全反射。

<figure>
  <img src="/images/game101/17-materials/p19-snell.png" width="1460" height="692" loading="lazy" alt="潜水员在水下看到圆形的水面窗口以及窗口外的全反射区域">
  <figcaption>岸上的整个半球被折进一个圆形窗口里。窗口外看到的是水下景物的反射。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=19" target="_blank" rel="noopener noreferrer">第 17 讲 · p.19</a></figcaption>
</figure>

### 菲涅尔反射率

斯涅尔定律只决定光往哪儿走。菲涅尔方程决定不同角度下有多少能量被反射。对空气和无吸收玻璃的平整界面，正入射时反射率为

$$
F_0=\left(\frac{\eta_i-\eta_t}{\eta_i+\eta_t}\right)^2
$$

取 $1$ 和 $1.5$，结果是 $0.04$。垂直看过去，一个界面反射约 4% 的入射功率。视线逐渐贴近表面，反射率会趋近于 1。这就是为什么隔着玻璃正看能看清窗外，斜着看却容易看见自己。

<figure>
  <img src="/images/game101/17-materials/p20-fresnel.png" width="1372" height="364" loading="lazy" alt="相机位置逐渐降低，桌面上纸盒的倒影越来越明显">
  <figcaption>对照纸盒底边下方。即使桌面材质不变，掠射角下的反射也会增强。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=20" target="_blank" rel="noopener noreferrer">第 17 讲 · p.20</a></figcaption>
</figure>

[导体](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=22)还会强烈吸收进入内部的光。不同波长的反射率不同，金和铜连高光都带有自己的颜色。

### 微表面模型与半程向量

从远处看，一块金属板有一条宏观法线 $\mathbf n$。放大看，上面有很多朝向不同的小镜面。给定入射和出射方向，只有法线沿着两者角平分线的那些小镜面，才能把光恰好送到眼睛里。

$$
\mathbf h=\frac{\omega_i+\omega_o}{\|\omega_i+\omega_o\|}
$$

把上面的镜面反射公式移项，就有 $\omega_i+\omega_o=2(\mathbf n\cdot\omega_i)\mathbf n$。所以当一个小镜面恰好把光送到眼睛时，它的法线就沿着 $\mathbf h$。这正是第 7 讲的半程向量。

Blinn–Phong 用一个幂次控制亮斑宽度。微表面模型把这个亮斑拆开来算，既考虑有多少小镜面朝向 $\mathbf h$，也考虑光能否照到它们、反射后会不会被挡住。

<figure>
  <img src="/images/game101/17-materials/p27-facets.png" width="1292" height="780" loading="lazy" alt="两种不同宽度的微表面法线分布、微观起伏和对应球体高光">
  <figcaption>上面的小镜面朝向集中，亮斑也集中。下面的朝向分散，高光被摊到了更大的角度范围。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=27" target="_blank" rel="noopener noreferrer">第 17 讲 · p.27</a></figcaption>
</figure>

对同一侧入射和出射的镜面反射分量，微表面 BRDF 常写成

$$
f_r=
\frac{D(\mathbf h)\,F(\omega_i,\mathbf h)\,G(\omega_i,\omega_o)}
{4(\mathbf n\cdot\omega_i)(\mathbf n\cdot\omega_o)}
$$

- $D$ 描述微表面法线的分布，粗糙度主要通过它影响高光的形状。
- $F$ 是单个微表面在这个入射角下的菲涅尔反射率。
- $G$ 处理周围微表面对入射光的遮挡和对出射光的遮蔽。

金属表面越粗糙，小镜面的朝向越分散，高光就越宽。固定灯和金属板，只移动相机，即使很宽的亮带也会跟着移动。换成理想漫反射表面，同一点的出射辐亮度就与观察方向无关了。

### 各向同性、互易性与能量守恒

<figure>
  <img src="/images/game101/17-materials/p33-brushed.png" width="1308" height="732" loading="lazy" alt="拉丝金属锅底出现随纹理方向延展的辐射状亮带">
  <figcaption>锅底留下的加工纹路给表面引入了方向。只知道宏观法线，还不足以确定亮带朝哪边伸展。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=33" target="_blank" rel="noopener noreferrer">第 17 讲 · p.33</a></figcaption>
</figure>

如果把光源方向和观察方向**一起绕法线旋转**，响应不变，材质就是各向同性的。此时两个方位角只需保留差值。拉丝金属、绸缎等还要看相对于纹路的角度，属于各向异性。

如果把**入射方向与出射方向交换**，普通互易反射材质满足 $f_r(\omega_i,\omega_o)=f_r(\omega_o,\omega_i)$。有方向性的拉丝金属仍可以满足互易性。交换方向后，照度、距离和投影面积可能变了，拍出的像素值未必相同。

对不额外提供能量的表面，固定入射方向，把反射分布在所有出射方向上积分，还必须满足

$$
\int_{\Omega^+} f_r(\omega_i,\omega_o)
\cos\theta_o\,\mathrm d\omega_o\le 1
$$

<figure>
  <img src="/images/game101/17-materials/p43-measure.png" width="1056" height="884" loading="lazy" alt="测角反射仪把样品放在中心，让光源和探测器从不同角度对准样品">
  <figcaption>一次测量对应一对方向。镜面高光越窄，越需要在峰值附近密集采样。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_17.pdf#page=43" target="_blank" rel="noopener noreferrer">第 17 讲 · p.43</a></figcaption>
</figure>

测量 BRDF 时，入射方向和出射方向各有两个角度，共四个自由度。各向同性让两个方位角可以合成一个相对角，互易性让交换方向后的测量可以复用。高光很窄时，若峰值恰好落在两个采样方向之间，插值就会低估亮度。

## 第 18 讲 · 高级光线传播与复杂外观建模

### 焦散与镜面光路

太阳光经过起伏的水面折射，在池底某些地方聚集，形成焦散（caustics）。从池底选一个点直接连到太阳，连线穿过水面时并没有按折射定律转弯。第 16 讲那条直线阴影射线解决不了这个问题。

<figure>
  <img src="/images/game101/18-light-transport/p11-caustic.png" width="1416" height="496" loading="lazy" alt="光穿过透明物体或在曲面上反射后，在桌面聚成明亮的焦散图案">
  <figcaption>亮纹只占桌面的一小块，却集中了很多条光路的贡献。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=11" target="_blank" rel="noopener noreferrer">第 18 讲 · p.11</a></figcaption>
</figure>

一条贡献光能的路径既要连通光源和相机，又要在穿过水面时满足折射定律。直接把两个端点连起来，很难同时满足这两个条件。

### 双向路径追踪与 Metropolis 光线传输

**双向路径追踪**（BDPT）从相机和光源各走一段，再尝试连接两边的顶点。比如灯罩只留一个小口，从房间里随机往回找，很难正好穿过它。从灯出发，却有机会先找到被照亮的那一小块天花板，再把它和相机一侧的路径连起来。

<figure>
  <img src="/images/game101/18-light-transport/p7-bdpt.png" width="1416" height="672" loading="lazy" alt="相同采样数下，带灯罩的台灯场景用普通路径追踪和双向路径追踪得到的结果">
  <figcaption>看台灯上方和墙角。这个场景中，从灯端出发更容易找到穿过灯罩开口的路径。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=7" target="_blank" rel="noopener noreferrer">第 18 讲 · p.7</a></figcaption>
</figure>

同一条完整路径可能从不同位置断开、再由不同策略连成。连接前要检查可见性和材质能否把两个方向接起来，合并结果时还要分配权重。理想镜面的出射方向被严格限制，两端随便挑点硬连，通常也接不上。

**Metropolis 光线传输（MLT）** 利用的是另一条线索。既然已经找到一条穿过门缝的高贡献路径，稍微改变其中几次采样，也许还能穿过门缝。算法在路径上做随机扰动，按接受概率决定是否转到新路径，也会尝试跨度更大的跳跃。它可以把许多样本花在难找的亮纹附近。代价是连续样本相关，探索不充分时会出现成片的噪声。

### 光子映射与密度估计

从灯出发追踪大量携带通量的样本，经过折射后，把它们在池底的落点、方向和能量记录下来。相机光线到达池底后，在交点附近找一小块区域，估计这里平均收到了多少功率。这就是**光子映射**（photon mapping）。

<figure>
  <img src="/images/game101/18-light-transport/p13-photons.png" width="1264" height="488" loading="lazy" alt="表面散布许多光子落点，以着色点 x 为中心取一个邻域估计密度">
  <figcaption>画一个更大的圆，能找到更多光子，也更容易把亮纹两侧的样本混在一起。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=13" target="_blank" rel="noopener noreferrer">第 18 讲 · p.13</a></figcaption>
</figure>

假设每个光子的通量已经按发射总数归一化。取半径 $r$ 的圆盘，附近表面近似平坦，最简单的辐照度估计就是

$$
\widehat E(x)\approx
\frac{\sum_{j\in B_r(x)}\Delta\Phi_j}{\pi r^2}
$$

要得到朝眼睛的辐亮度，还要根据光子到达的方向乘相应的 BRDF。半径大，结果稳定，却把细节抹平了。半径很小，圆里可能一个光子都没有。

固定半径不断发射光子，噪声会减小，亮纹却可能一直偏宽。即使光子数趋于无穷，算出的也是圆盘里的平均值，和中心点的值仍有偏差。

**无偏性**要求给定样本数下估计量的期望等于真值。**一致性**要求样本数增大时估计量依概率收敛到真值。光子映射要兼顾两件事，半径逐渐缩小，邻域里的有效样本数仍然增加。例如局部光子密度近似均匀时，半径减半、发射数增到 8 倍，面积只剩四分之一，预计仍能收到原来两倍的光子。

顶点连接与合并（[VCM](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=16)）既尝试连接两条子路径，也允许合并两个足够近的顶点。即时辐射度（Instant Radiosity）把光源路径上受照的点当作虚拟点光源，用它们照亮其他表面。当虚拟点光源贴近着色点时，距离平方反比项可能产生很亮的斑点。

### 参与介质与体积散射

雾天打开车灯，站在侧面也能看见一条光束。光在到达墙面之前，就有一部分被雾滴散射到了眼睛里。

<figure>
  <img src="/images/game101/18-light-transport/p24-scattering.png" width="1280" height="348" loading="lazy" alt="一束光在介质里分别发生吸收、发射、出散射和入散射">
  <figcaption>沿黑色箭头观察。吸收和出散射减少这个方向上的光，发射和入散射增加它。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=24" target="_blank" rel="noopener noreferrer">第 18 讲 · p.24</a></figcaption>
</figure>

这种会参与光传播的物质叫**参与介质**。在均匀介质里，只算原光束能直接穿过多少。若单位距离的消光系数为 $\sigma_t$，走过距离 $d$ 后的透射率是 $T(d)=e^{-\sigma_t d}$。例如一米雾让原光束剩下一半，两米就剩四分之一。最终看到的颜色还要加上沿途进入视线的光。

表面路径追踪在交点选下一个方向，[体积路径追踪](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=26)还要决定在介质里走多远才发生下一次散射。到达散射点时，用相函数描述光偏向哪个方向。云层的亮边和雾中的光柱都与此有关。

### 次表面散射

用手电筒贴着手指照，光能从旁边一圈皮肤透出来。第 15 讲的 BRDF 只联系同一个点的入射和出射方向。要描述这种**次表面散射**，还要知道光从哪个位置进来、在哪个位置出去。

<figure>
  <img src="/images/game101/18-light-transport/p60-bssrdf.png" width="1488" height="796" loading="lazy" alt="同一张脸分别使用局部表面反射和次表面散射，鼻翼与唇周的明暗过渡不同">
  <figcaption>看鼻翼的暗部和唇边，光在皮肤内部走了一段，附近位置的受光也影响了这里的颜色。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=60" target="_blank" rel="noopener noreferrer">第 18 讲 · p.60</a></figcaption>
</figure>

BSSRDF 同时依赖入射点、出射点和两端的方向。计算一点的出射辐亮度时，除了对方向积分，还要对可能的入射位置积分。这也解释了鼻翼的暗部为何会受到附近亮处的影响。

### 毛发、织物与微小闪点

<figure>
  <img src="/images/game101/18-light-transport/p33-hair.png" width="872" height="856" loading="lazy" alt="单根发丝内部的 R、TT 和 TRT 光路，分别经历反射、穿透和内部反射">
  <figcaption>同一根头发上，一部分光在表面反射，另一部分进入内部再出来。它们的颜色和亮带位置都可能不同。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=33" target="_blank" rel="noopener noreferrer">第 18 讲 · p.33</a></figcaption>
</figure>

Kajiya–Kay 模型利用发丝切线描述细长的高光。[Marschner 模型](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=33)进一步区分图中的几类光路。动物毛发还可能有明显的髓质层，[双层圆柱模型](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=42)把内部散射也算进去。沙粒等颗粒材料同样要考虑光在许多小颗粒之间怎样传播。

拍一件衬衫的全身照时，一层带有方向性反射的表面可能已经够用。拉近到能看到纱线之间的空隙，[布料](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=64)可以建成有密度的介质，或直接建模一根根纤维。选择表示方法时，先估计一个像素实际覆盖了多少结构。

<figure>
  <img src="/images/game101/18-light-transport/p76-glints.png" width="1220" height="696" loading="lazy" alt="大面积统计得到的光滑法线分布和小区域里带有多个尖峰的分布">
  <figcaption>把一个像素覆盖的区域缩小，真正参与反射的微表面数量也会变少。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=76" target="_blank" rel="noopener noreferrer">第 18 讲 · p.76</a></figcaption>
</figure>

大范围统计出的微表面法线分布很光滑，一个像素内却可能只有几片方向合适的小镜面。相机一动，它们忽明忽暗，金属漆就有了闪点。若只把法线平均成一个方向再算高光，可能把这些亮点全部抹掉。细节接近光的波长时，还要考虑[衍射等波动效应](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_18.pdf#page=92)。

木纹可以用定义在三维空间里的函数生成。切开木块，端面和侧面的纹理便来自同一组内部结构在不同截面上的取值。

## 第 19 讲 · 相机与透镜

### 针孔成像

把一片裸露的传感器放在房间里，每个感光单元都能收到许多方向来的光。它记录了辐照度，却没有把来自不同物体的光分开。在前面放一块只开了小孔的挡板，到达各个位置的光就有了方向上的选择。画面暗了，空间结构反而出现了。

针孔让一个场景点、光心和像点共线。真实传感器放在孔后，得到倒像。第 4 讲把虚拟成像面放在孔前，得到正立的图像。两种画法用了同一组直线，近裁剪面也不需要对应机身里的某个部件。

### 焦距、传感器和视场角

在针孔模型里，把投影中心到成像面的距离记作 $f$，传感器高度记作 $h$。从中心向上下边缘各连一条线，得到

$$
\theta_y=2\arctan\frac{h}{2f}
$$

<figure>
  <img src="/images/game101/19-cameras/p16-fov.png" width="1392" height="860" loading="lazy" alt="左边是不同焦距的取景角，右边四张照片从整座建筑逐渐收紧到屋顶">
  <figcaption>比较教堂两座塔楼的相对位置和周围被裁去的部分。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=16" target="_blank" rel="noopener noreferrer">第 19 讲 · p.16</a></figcaption>
</figure>

把高 24 mm 的传感器装在焦距 50 mm 的相机上，垂直视场角约为 $27^\circ$。传感器的高度减半，镜头不变，就只截取了原来画面中间的一段。若把焦距也减半，取景范围就恢复了。对实际镜头，这个公式近似对应对焦在远处的情况。

固定机位换长焦，针孔模型中所有点的投影坐标都相对主点按同一比例放大。裁出相同的画面范围后，透视关系没有变。拍人像时，为了让脸在画面中占据的比例不变，换长焦后通常还要后退，这才改变了鼻尖和耳朵的远近比例。

假设鼻尖到相机是 30 cm，耳朵是 40 cm。放在这两个深度处的两把等长小尺，投影长度之比是 $40/30\approx1.33$。相机后退 100 cm 后，比例变成 $140/130\approx1.08$。**真正改变近远比例的是拍摄位置。**

### 光圈、快门与 ISO

传感器在一段时间里累积光能。若照度近似不变，单位面积上的曝光量就是 $H=E\Delta t$。在焦距固定的简化模型下，光圈直径为 $D$，光圈值（f-number）为 $N=f/D$。入光面积正比于 $D^2$，因此

$$
H\propto\frac{\Delta t}{N^2}
$$

把光圈从 $f/4$ 收到 $f/5.6$，直径约缩到 $1/\sqrt2$，单位时间收到的光约减半。把曝光时间从 $1/250$ 秒延长到 $1/125$ 秒，曝光量就大致补回来了。

| 操作 | 光子数量怎样变 | 还会改变什么 |
| --- | --- | --- |
| 开大光圈 | 增加 | 离焦的点通常更模糊 |
| 延长曝光时间 | 增加 | 运动的物体在画面上留下更长的轨迹 |
| 固定光圈和快门，提高数字相机的 ISO | 入射光子数不变 | 改变信号增益或输出映射，也可能更容易看出噪声 |

假设车灯在画面上每秒移动 1000 个像素。刚才两次曝光的亮度接近，车灯留下的轨迹却从 4 个像素拉长到了 8 个。**曝光量相同，照片仍会不同。**

[卷帘快门](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=30)还能让快速旋转的螺旋桨看起来是弯的。它逐行开始曝光，顶端和底端记录的是不同瞬间的叶片。即使每一行的曝光都短到足以冻住运动，拼到一起的叶片也可能是弯的。

### 薄透镜成像

针孔进光太少。直接把孔开大，同一个物点来的光会打在传感器的不同位置。透镜能把经过孔径不同位置的光重新汇聚。麻烦在于，来自不同距离的物点，汇聚的位置也不同。

<figure>
  <img src="/images/game101/19-cameras/p42-thinlens.png" width="1356" height="592" loading="lazy" alt="物点发出的平行于主轴的光线经透镜折射后穿过焦点，与穿过光心的光线交于像点">
  <figcaption>画两条特殊光线就能找到像点。焦距是平行光的会聚距离，近处物体的像距通常更大。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=42" target="_blank" rel="noopener noreferrer">第 19 讲 · p.42</a></figcaption>
</figure>

设物距为 $z_o$，像距为 $z_i$，焦距为 $f$。这里都用正距离。物体高度为 $h_o$，倒像高度的绝对值为 $h_i$。沿过光心的射线看，$h_i/h_o=z_i/z_o$。沿先平行主轴、后经过焦点的射线看，$h_i/h_o=(z_i-f)/f$。两式相等，整理得

$$
\frac1{z_o}+\frac1{z_i}=\frac1f
$$

让物距从无穷远减小到 $2f$，像距就从接近 $f$ 增大到 $2f$。物体越靠近，清晰的像反而离透镜越远。想让近处也拍清楚，传感器和透镜之间的距离就得跟着调。

### 弥散圆和景深

<figure>
  <img src="/images/game101/19-cameras/p49-coc.png" width="1288" height="640" loading="lazy" alt="光线先在像平面会聚，再在蓝色的传感器平面形成有直径的光斑">
  <figcaption>黑色竖线标出这束光应该会聚的位置。蓝线离它越远，截到的光锥越宽。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=49" target="_blank" rel="noopener noreferrer">第 19 讲 · p.49</a></figcaption>
</figure>

假设传感器到透镜的距离为 $z_s$。用图中两个相似三角形，得到弥散圆（circle of confusion，CoC）的直径

$$
c=D\,\frac{|z_s-z_i|}{z_i}
$$

合焦时 $z_s=z_i$，理想几何模型里 $c=0$。偏离焦平面同样多，光圈直径减半，弥散圆也减半。给定一个能接受的模糊直径，满足条件的那段物距范围就是**景深**。

算一个极端的例子。相机对焦在无穷远，传感器放在 $z_s=f$。现在拍一个距透镜 $2f$ 的点，它应该在 $z_i=2f$ 处成像。传感器恰好在光锥的半途，截到的圆直径就是 $D/2$。收小光圈，汇聚位置没变，摊在传感器上的光斑却变小了。

<figure>
  <img src="/images/game101/19-cameras/p59-focus.png" width="1400" height="552" loading="lazy" alt="前景人物合焦，开大光圈时背景建筑模糊，收小光圈时背景细节清晰">
  <figcaption>比较人物身后穹顶的窗框。收小光圈时，更多距离上的点看起来都足够清楚。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=59" target="_blank" rel="noopener noreferrer">第 19 讲 · p.59</a></figcaption>
</figure>

### 用光线追踪模拟对焦

先从像素中心经过透镜中心，找到这条直线与选定的**物方对焦平面**的交点 $Q$。再在光圈内取不同的位置，从这些位置分别朝 $Q$ 发射射线，把得到的辐亮度加权平均。

<figure>
  <img src="/images/game101/19-cameras/p57-aperturerays.png" width="1172" height="500" loading="lazy" alt="同一传感器位置经过透镜不同位置发出射线，在选定的物方平面交于同一点">
  <figcaption>两条线在兔子所在的对焦平面相交。换到前后不同深度，它们就分开了。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_19.pdf#page=57" target="_blank" rel="noopener noreferrer">第 19 讲 · p.57</a></figcaption>
</figure>

若 $Q$ 在一张正对相机的报纸上，且中间无遮挡，各条射线就会读到同一处字迹。把报纸挪近一点，射线还没来得及相交就碰到了纸，读到的可能既有黑色笔画，也有白色纸面。平均以后，字的边缘就糊了。

把光圈缩成一个点，所有射线都从透镜中心出发，便回到了针孔模型。

## 第 20 讲 · 光场、颜色与感知

### 全光函数与四维光场

同一个像素从光圈的不同位置发出射线，得到的颜色可能不同。普通相机在曝光时把各个方向的贡献累加起来。如果能分别记录它们，拍完之后就可以重新组合这些光线，改变观察位置或对焦距离。

把观察位置 $(x,y,z)$、观察方向 $(\theta,\phi)$、波长 $\lambda$ 和时间 $\tau$ 都写出来，就得到七维的**全光函数**（plenoptic function）。

$$
P(x,y,z,\theta,\phi,\lambda,\tau)
$$

固定拍摄时间，按三个通道各自的响应曲线对光谱积分，得到 RGB。每个通道还剩位置三维、方向二维。第 15 讲说过，光在真空中传播时，两次交互之间的辐亮度不变。把相机沿观察方向往前挪一点，只要没越过表面，查到的仍是同一条光线。沿线的位置可以省掉一维，剩下的四维就构成了这里说的**光场**。

<figure>
  <img src="/images/game101/20-light-fields-color/p23-twoplanes.png" width="1320" height="808" loading="lazy" alt="光场的双平面参数化，紫色直线连接两个平面上的点">
  <figcaption>固定左侧平面上的一个点，向右侧平面的不同位置连线。每条线对应同一台针孔相机的一个观察方向。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=23" target="_blank" rel="noopener noreferrer">第 20 讲 · p.23</a></figcaption>
</figure>

课件用两张平行平面给光线编号。沿约定的观察方向，依次记下它和两张平面的交点 $(s,t)$、$(u,v)$，这条光线的颜色就记为 $L(s,t,u,v)$。这种表示只覆盖依次穿过这两个平面的光线。

- 固定 $(s,t)$，让 $(u,v)$ 变化，相当于从同一个位置朝不同方向看，得到一张针孔图像。
- 改变 $(s,t)$，就有了一组从不同位置看到的图像。
- 固定 $(u,v)$，让 $(s,t)$ 变化，可以看到经过第二张平面上同一点的光随方向怎样变化。那个点未必在真实物体表面上。

<figure>
  <img src="/images/game101/20-light-fields-color/p24-lightfield.png" width="1188" height="892" loading="lazy" alt="四维光场按两种切片方式排列，上方是一组视角图，下方是一组方向切片">
  <figcaption>找到上排红框里的那幅小图，再和右边的放大图对应。每张二维图只占四维数据中的一片。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=24" target="_blank" rel="noopener noreferrer">第 20 讲 · p.24</a></figcaption>
</figure>

### 视差与深度

只看水平方向。把两张平面的距离设为 1，第一张平面上的相机中心横坐标为 $s$。在相机前方深度 $Z$ 处选一个点，横坐标为 $X$。它的连线在第二张平面上经过 $u$。从相机正前方开始量，像点的横坐标就是 $a=u-s$。

假设所有相机的光轴平行，只沿水平方向移动。由相似三角形可得

$$
\begin{aligned}
a&=\frac{X-s}{Z}\\
\Delta a&=-\frac{\Delta s}{Z}
\end{aligned}
$$

相机向右移动 1 个单位。深度为 2 的点在像面上向左移 0.5 个单位，深度为 10 的点只移 0.1 个单位。**光场没有单独存一张深度图，深度却影响同一个点在不同照片里的移动量。**

把各张照片的同一行按相机位置叠起来，固定点会留下斜线。以 $s$ 为横轴、$a$ 为纵轴，斜率就是 $-1/Z$。这类切片叫极平面图像（EPI）。前提是能认出同一个点。白墙上没有明显的纹理，杯子上的高光会随视角移动，想靠颜色找到同一个点就很难。遇到遮挡边界，一个点甚至只在部分照片中出现，斜线也会在这里断开。

### 微透镜阵列与重新对焦

普通像素把不同入射方向的贡献加在一起。光场相机在传感器前放置微透镜阵列，让一小组感光单元分工记录不同方向的光。取每组中相同相对位置的样本，可以得到一个子孔径视图。换一个位置，就像把眼睛在主镜头的光圈里轻轻挪动。

<figure>
  <img src="/images/game101/20-light-fields-color/p35-microlens.png" width="1388" height="1044" loading="lazy" alt="入射光经过微透镜阵列后落在传感器上不同的感光单元">
  <figcaption>左边照片里，每一个小圆盘都对应一枚微透镜。沿右图红、蓝两组光线看，同一枚微透镜下的感光单元记录了不同的方向。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=35" target="_blank" rel="noopener noreferrer">第 20 讲 · p.35</a></figcaption>
</figure>

把一根手指竖在书页前，左右眼轮流看。对齐书上的字，手指就左右跳。对齐手指，书上的字又错开。重新对焦也可以这样做。

设两张参数平面相距 1，相机向右移动 1。由相似三角形，深度为 10 的书页在图上向左移 0.1，深度为 2 的手指向左移 0.5。把第二张图向右移 0.1，字对齐了，手指还差 $0.5-0.1=0.4$。这时把各视角平均，字很清楚，手指边缘却散开了。若改为向右移 0.5，清楚的就换成了手指。

代价在于传感器的总采样数有限。若每 $10\times10$ 个感光单元分给同一位置的 100 个方向，在这种简单排布下，两个空间维度各只剩原来十分之一的采样点。

### 光谱、视锥细胞与同色异谱

沿一个方向把光按波长展开，就能看到它的光谱。[日光、白炽灯和荧光灯](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=43)的光谱功率分布（SPD）差异很大，经过视觉适应，它们照亮的白纸却都可能看起来是白的。

视网膜上的视杆细胞在弱光下很敏感。日常明亮环境中，颜色视觉主要依赖三类视锥细胞 S、M、L。它们分别对短、中、长波段比较敏感，响应范围有大量重叠。

<figure>
  <img src="/images/game101/20-light-fields-color/p49-cones.png" width="1108" height="716" loading="lazy" alt="S、M、L 三类视锥细胞随波长变化的响应曲线">
  <figcaption>同一束单色光可以同时引起几类视锥细胞的响应。一个视锥细胞并不专门识别某种颜色。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=49" target="_blank" rel="noopener noreferrer">第 20 讲 · p.49</a></figcaption>
</figure>

把到眼睛的光谱记为 $S(\lambda)$，某类视锥的敏感度记为 $s_k(\lambda)$。只看这一层响应，可以写成

$$
c_k=\int S(\lambda)s_k(\lambda)\,\mathrm d\lambda
$$

整条光谱压成三个数，许多细节都丢了。两条不同光谱可以产生相同的三刺激值，在给定观察条件下看起来是同一种颜色，叫作**同色异谱**（metamerism）。显示器只要在自己的色域内匹配这样的视觉响应，就不必复现太阳或灯泡的完整光谱。

这也解释了为什么两件在店里看起来同色的衣服，到了阳光下却有区别。眼睛收到的光谱跟照明光谱和布料反射率都有关。换了照明，原先恰好相同的三组积分可能就不相同了。

### 配色实验与 CIE XYZ

[配色实验](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=60)把视野分成两半。一边放待匹配的单色光，另一边调三盏原色灯。有些单色光怎样调都配不出来，实验者就把其中一盏灯挪到待匹配的一侧。假如匹配结果是

$$
C+rR=gG+bB
$$

移项以后，$C=-rR+gG+bB$。负数记录的是那盏灯在实验的哪一侧。真实的灯仍然只发出正的光功率。

<figure>
  <img src="/images/game101/20-light-fields-color/p70-matching.png" width="916" height="668" loading="lazy" alt="CIE RGB 配色曲线中，红色曲线在部分波长区间低于零">
  <figcaption>对照前面的视锥响应曲线。配色函数里可以有负数，两组曲线描述的是不同的实验。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=70" target="_blank" rel="noopener noreferrer">第 20 讲 · p.70</a></figcaption>
</figure>

CIE XYZ 对配色函数做了线性变换，选用一组假想原色，让可见光谱对应的三刺激值非负，其中 $Y$ 与亮度（luminance）对应。用三个分量的和归一化，就把色度单独拿出来。

$$
\begin{aligned}
x&=\frac{X}{X+Y+Z}\\
y&=\frac{Y}{X+Y+Z}
\end{aligned}
$$

第三个归一化分量是 $1-x-y$。把光谱整体乘两倍，$x,y$ 不变，$Y$ 加倍。纯黑时分母为零，不能据此定义色度。

<figure>
  <img src="/images/game101/20-light-fields-color/p78-gamut.png" width="896" height="884" loading="lazy" alt="CIE xy 色度图中，sRGB 三个原色的色度点围出一个三角形">
  <figcaption>连接两个原色得到可混合的线段，再加入第三个原色，就得到三角形区域。三角形外的颜色无法用这组三原色正值相加得到。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=78" target="_blank" rel="noopener noreferrer">第 20 讲 · p.78</a></figcaption>
</figure>

同样一组三个 RGB 数值，在不同的原色、白点和编码方式下，表示的颜色也可能不同。

不同的颜色空间适合不同的操作。选色时，HSV 把色相、饱和度和明度分开调。想比较两种颜色看起来差多少，CIELAB 用 $L^*$ 表示明度，$a^*,b^*$ 表示两个对立色方向，尝试让数值距离接近感知差异。印刷里的 CMYK 则利用油墨吸收部分入射光，显示器则把各原色的光加在一起。

### 线性光照与 sRGB 编码

一个像素一半被白色三角形覆盖，另一半是黑色背景。按覆盖率在线性空间里求平均，结果是 $0.5$。把它编码到 sRGB 时，归一化的输出值为

$$
\begin{aligned}
c&=1.055(0.5)^{1/2.4}-0.055\\
&\approx0.735
\end{aligned}
$$

将 $255c$ 四舍五入，得到 **188**。直接平均两个已经编码的数 $0$ 和 $255$，四舍五入得到 128。把 128 解码回去，线性值只有约 $0.216$。这就是为什么在线性化之前混合颜色，边缘可能发暗。

同理，第 9 讲算到的线性灰度 $0.194$，若直接按 sRGB 编码，写入 8 位图像的灰度值约为 **122**。

用 sRGB 编码的颜色贴图，参与光照、过滤和混合之前要恢复线性值。法线、粗糙度和深度等数据贴图则要按各自的编码读取。例如法线贴图的 $0.5$ 通过 $2c-1$ 恰好变成 0。若先做 sRGB 解码，$0.5$ 会变成约 $0.214$，还原后的法线就偏向了一侧。

### 亮度与明暗感知

<div class="figure-grid">
<figure>
  <img src="/images/game101/20-light-fields-color/p89-checker.png" width="1116" height="856" loading="lazy" alt="绿色圆柱在棋盘上投下阴影，A 位于暗格，B 位于阴影中的亮格">
  <figcaption>先判断 A 和 B 哪一个更亮。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=89" target="_blank" rel="noopener noreferrer">第 20 讲 · p.89</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/20-light-fields-color/p94-isolated.png" width="1184" height="844" loading="lazy" alt="遮掉棋盘和圆柱后只留下 A 和 B 两块灰色区域">
  <figcaption>去掉周围的格子和阴影，两个色块看起来接近了。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_20.pdf#page=94" target="_blank" rel="noopener noreferrer">第 20 讲 · p.94</a></figcaption>
</figure>
</div>

A 和 B 的像素值相同。周围的格子和圆柱投下的阴影让人把 B 理解为阴影中的浅色格子。视觉系统在估计表面明暗时，也利用了周围的光照线索。

## 第 21 讲 · 动画与模拟（关键帧、质点弹簧与运动学）

一个人伸手去拿桌上的杯子。手要在第 24 帧碰到杯把，手臂的姿势要自然，袖口还得随着手腕晃动。关键帧可以指定到达的时刻，运动学可以求出关节角，袖口的形变则可以交给物理模拟。

### 关键帧与运动曲线

动画师可以只指定几个重要时刻的姿势。把每个姿势写成一组参数，随时间对各个参数插值，就得到了中间帧。即使所有关键帧都准确经过，动作也未必自然。

<figure>
  <img src="/images/game101/21-animation/p20-keyframes.png" width="1348" height="828" loading="lazy" alt="同一组关键帧，上排用折线连接，下排用光滑曲线连接">
  <figcaption>横轴是时间，纵轴是手腕的位置。比较两排经过第二个蓝点时的斜率，手腕改变运动方向的方式就藏在这里。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=20" target="_blank" rel="noopener noreferrer">第 21 讲 · p.20</a></figcaption>
</figure>

假设手腕在第 0、1、2 秒的位置分别是 0、10、10 cm。用直线连接，前一秒匀速前进，到了第 1 秒瞬间停下。若要让手在碰到杯把前就开始减速，可以用第 11 讲的办法控制曲线的末端切线。

例如只看第一秒，把经过的时间按这一秒归一化成 $u\in[0,1]$。比较两种插值（单位为 cm）。

$$
\begin{aligned}
x_1(u)&=10u\\
x_2(u)&=10(3u^2-2u^3)
\end{aligned}
$$

开始、过半和结束时，手的位置都一样。可第二条曲线的导数是 $60u(1-u)$，手从静止开始，中间最快，到杯把处又停了下来。**只比这三帧，甚至发现不了两种动作的区别。** 遇到突然碰撞，反而可能需要保留速度的跳变。

### 质点弹簧系统

弹簧两端各有一个质点 A、B。计算弹簧对 A 的作用力时，记从 A 指向 B 的单位向量为 $\mathbf e$，当前长度为 $\ell$，原长为 $\ell_0$，劲度系数为 $k$。

$$
\begin{aligned}
\ell&=\|\mathbf x_B-\mathbf x_A\|\\
\mathbf e&=\frac{\mathbf x_B-\mathbf x_A}{\ell}\\
\mathbf F_A&=k(\ell-\ell_0)\mathbf e
\end{aligned}
$$

假定两端没有重合。弹簧被拉长时，$\ell-\ell_0>0$，A 被拉向 B。弹簧受压时，系数为负，A 被推离 B。B 受到的力始终是 $-\mathbf F_A$。

### 相对速度与阻尼

如果 A、B 同时向右匀速移动，速度都很大，弹簧长度却没有变化。沿弹簧方向的相对速度才是长度的变化率。

$$
\dot\ell=(\mathbf v_B-\mathbf v_A)\cdot\mathbf e
$$

当弹簧还在伸长时，要把 A 往 B 的方向拉，阻止它们继续分开。因此 A 端的内部阻尼可写为 $\mathbf F_{d,A}=k_d\dot\ell\,\mathbf e$，另一端取反。两端一起平移，这项恰好为零。

还可以从能量检查符号。两端阻尼力做功的总功率是

$$
\begin{aligned}
P&=\mathbf F_{d,A}\cdot(\mathbf v_A-\mathbf v_B)\\
 &=-k_d\dot\ell^2\le 0
\end{aligned}
$$

只要 $k_d\ge 0$，无论弹簧伸长还是缩短，阻尼都不会往系统里添能量。全局阻尼常写成 $-c\mathbf v$，它还会减慢整根绳子的平移。

### 布料中的拉伸、剪切与弯曲

<div class="figure-grid">
<figure>
  <img src="/images/game101/21-animation/p37-shear.png" width="504" height="548" loading="lazy" alt="只沿水平和竖直方向连接弹簧的方格网">
  <figcaption>推动上边，正方形可以变成平行四边形，四条边仍然等长。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=37" target="_blank" rel="noopener noreferrer">第 21 讲 · p.37</a></figcaption>
</figure>
<figure>
  <img src="/images/game101/21-animation/p39-diagonal.png" width="504" height="548" loading="lazy" alt="每个方格再沿两条对角线添加弹簧">
  <figcaption>四条边的长度没变，两条对角线却一长一短。这时已经有了恢复力。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=39" target="_blank" rel="noopener noreferrer">第 21 讲 · p.39</a></figcaption>
</figure>
</div>

横竖方向的结构弹簧抵抗拉伸，对角线上的弹簧抵抗剪切。想让布料对折弯也有抵抗力，还可以[连接隔一个点的邻居](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=40)。把已有弹簧一味调硬，不能补出连接关系里根本没有约束的运动。

模拟时要先在同一时刻的状态上累加所有力，再由 $\mathbf a=\mathbf F/m$ 求各个质点的加速度。固定端虽然不移动，和它相连的弹簧仍会给另一端施力。把一条弹簧的结果立刻写进位置，再去算下一条，遍历顺序就会影响整根绳子。

课上还讲到两种相关思路。[有限元法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=42)从连续材料的变形出发，离散到单元上计算应力与力。[粒子系统](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=44)则可以为每个粒子记录位置、速度、寿命等属性，按规则生成、受力、运动、消失。烟花的粒子各自飞行，鸟群还会根据邻居调整方向。它们不一定像绳子那样有固定的连接关系。

### 正向运动学与逆向运动学

用两根杆模拟上臂和前臂，长度为 $\ell_1,\ell_2$。按图中的约定，从竖直的 $+z$ 轴朝 $+x$ 轴量出上臂的角度 $\theta_1$，再从上臂量出肘关节的相对转角 $\theta_2$。已知角度求手的位置，就是**正向运动学**（FK）。

<figure>
  <img src="/images/game101/21-animation/p56-fk.png" width="1308" height="684" loading="lazy" alt="两段机械臂从肩部到肘部再到末端，第二个关节角以第一段为参考">
  <figcaption>上臂转动会带着前臂一起转，所以前臂相对世界的角度是两个关节角之和。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=56" target="_blank" rel="noopener noreferrer">第 21 讲 · p.56</a></figcaption>
</figure>

$$
\begin{aligned}
p_z&=\ell_1\cos\theta_1+\ell_2\cos(\theta_1+\theta_2)\\
p_x&=\ell_1\sin\theta_1+\ell_2\sin(\theta_1+\theta_2)
\end{aligned}
$$

两个角度都为零时，手在肩的正上方，$p_x=0$。这里横坐标用正弦，正是因为角度从竖直方向量起。

给定杯把的位置，反过来求能让手碰到它的关节角，就是**逆向运动学**（IK）。记肩到杯把的距离为 $r$，把上面两式平方相加，可以消掉整条手臂的朝向。

$$
\cos\theta_2=\frac{r^2-\ell_1^2-\ell_2^2}{2\ell_1\ell_2}
$$

<figure>
  <img src="/images/game101/21-animation/p64-ik.png" width="792" height="552" loading="lazy" alt="两段长度固定的手臂以两个不同的肘部姿势够到同一目标">
  <figcaption>末端重合，肘却可以在连线的两侧。目标点本身无法决定选哪一种姿势。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=64" target="_blank" rel="noopener noreferrer">第 21 讲 · p.64</a></figcaption>
</figure>

如果 $r>\ell_1+\ell_2$，手伸直也够不着。若 $r<|\ell_1-\ell_2|$，手臂折到底也够不到离肩这么近的位置。代入上式，这两种情况都会让余弦值跑出 $[-1,1]$。

若两段手臂各长 1，杯把在 $(p_x,p_z)=(1,1)$，就有 $\cos\theta_2=0$。可以先向上伸，再向右弯，也可以先向右伸，再向上弯。手的位置一样，肘的位置却差了一大截。动画里要结合关节限位和上一帧的姿势选解，否则手一直抓着杯把，肘部却可能突然翻到另一侧。

### 骨骼蒙皮与表情混合

绑定（rigging）给动画师提供一组能操纵角色的控制器。骨骼蒙皮把顶点和骨骼联系起来。前臂中部的顶点可以主要跟随一根骨骼，肘部附近则要在几根骨骼之间分配影响。

线性混合蒙皮让每根骨骼分别变换同一个顶点，再对得到的位置加权平均。这个平均会损失体积。想象一根圆杆沿自身轴线扭转，一端固定，另一端旋转 $180^\circ$。表面一点的两个候选位置恰好在圆截面的一条直径两端。若各取一半，顶点就落到了圆心。

脸上的表情还可以用 **Blend Shapes**。从中性脸 $V_0$ 出发，把每个表情网格 $V_i$ 相对于中性脸的位移按权重叠加。

$$
V(t)=V_0+\sum_i w_i(t)(V_i-V_0)
$$

<figure>
  <img src="/images/game101/21-animation/p73-blend.png" width="1488" height="908" loading="lazy" alt="同一个角色的两幅面部图，左侧是变形网格，右侧是着色结果">
  <figcaption>想判断一个表情控制得好不好，可以先看唇角和眼睑处的网格怎样运动，再看最终着色。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=73" target="_blank" rel="noopener noreferrer">第 21 讲 · p.73</a></figcaption>
</figure>

$V_i-V_0$ 逐顶点相减。若中性脸上的某个索引对应嘴角，那么在每个表情网格上，这个索引也必须指向同一个嘴角。否则插值得到的位移里就混进了顶点对应的误差。

[动作捕捉](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_21.pdf#page=78)可以记录真人的运动，再拟合到角色的骨架或表情参数上。演员和角色的脸型不同，标记点也可能被遮住。把观测转换成能编辑的控制参数，才能在保留表演细节的同时调整动作。

## 第 22 讲 · 动画与模拟（数值积分、刚体与流体）

### 状态方程与显式欧拉法

在光滑的水平桌面上，把弹簧的一头固定，另一头连上一个小球。往右拉开一段距离，松手。刚松开的瞬间，速度为零，加速度向左。如果按当前速度走一步，小球根本没动。如果按当前加速度一直算下去，又忽略了弹簧缩短以后拉力也会变小。

把位置和速度合在一起，记作状态 $y=(\mathbf x,\mathbf v)$。牛顿第二定律告诉我们，在任一给定状态下，状态变化得有多快。

$$
\begin{aligned}
\dot{\mathbf x}&=\mathbf v\\
\dot{\mathbf v}&=\mathbf F(\mathbf x,\mathbf v,t)/m
\end{aligned}
$$

已知初始状态，沿着这个变化率往前推，就是常微分方程的**初值问题**。最直接的近似是把当前的变化率用满一整步。取步长 $h$，得到显式欧拉法（Explicit Euler）。

$$
\begin{aligned}
\mathbf x_{n+1}&=\mathbf x_n+h\mathbf v_n\\
\mathbf v_{n+1}&=\mathbf v_n+h\mathbf a_n
\end{aligned}
$$

<figure>
  <img src="/images/game101/22-simulation/p8-euler.png" width="1300" height="628" loading="lazy" alt="从同一初值出发，欧拉法用两种步长沿切线前进，逐渐偏离真实轨迹">
  <figcaption>每走一步都得重新估计方向。大步跨过一段转弯的地方，等到下一次修正，起点已经偏了。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=8" target="_blank" rel="noopener noreferrer">第 22 讲 · p.8</a></figcaption>
</figure>

### 显式欧拉法的能量误差

只考虑水平方向，忽略阻尼，把平衡位置记作 $x=0$。选取合适的单位，让质量和劲度系数都等于 1。这时 $a=-x$，总能量是 $E=(x^2+v^2)/2$。真实运动在 $(x,v)$ 平面上画一个圆，半径始终不变。

从 $x=1,v=0$ 松手，取 $h=0.1$。显式欧拉法走完第一步，位置还是 1，速度已经变成 $-0.1$。**弹簧的势能一点没少，质点却凭空多了一份动能。**

把任意一步的更新式代回能量，交叉项恰好抵消。

$$
\begin{aligned}
2E_{n+1}
&=(x_n+hv_n)^2\\
&\quad+(v_n-hx_n)^2\\
&=(1+h^2)(x_n^2+v_n^2)
\end{aligned}
$$

每一步只多出 1%，100 步后能量却变成了原来的 $1.01^{100}\approx2.70$ 倍。对这个无阻尼振子，只要步长固定且大于零，显式欧拉法就会不断增加能量。减小步长可以让它在同一段时间里偏得少些。

### 半隐式欧拉法与隐式欧拉法

先按当前受力更新速度，再用**新速度**更新位置，得到半隐式欧拉法。

$$
\begin{aligned}
v_{n+1}&=v_n-hx_n\\
x_{n+1}&=x_n+hv_{n+1}
\end{aligned}
$$

第一步位置变成 $0.99$，能量从 $0.5$ 变成 $0.49505$，后面还会再升回来。在这个例子中，$0<h<2$ 时能量在一个有限范围里波动。一般的单弹簧有固有角频率 $\omega=\sqrt{k/m}$，对应条件是 $h\omega<2$。

把弹簧的劲度系数调成 4 倍，振动频率就翻倍。想让每个周期仍有同样多的步数，步长就得减半。整条绳子有多种振动模式，其中振得最快的尤其值得留意。

隐式欧拉法连加速度也取下一时刻的值。仍取 $m=k=1$，两条式子需要一起求解。

$$
\begin{aligned}
x_{n+1}&=x_n+hv_{n+1}\\
v_{n+1}&=v_n-hx_{n+1}
\end{aligned}
$$

把旧状态写成新状态的函数，再将两式平方相加，这一次得到 $E_{n+1}=E_n/(1+h^2)$。即使没有物理阻尼，数值方法本身也在耗散能量。

对于非线性的力，下一步的未知状态出现在力的表达式里，通常需要用牛顿法等迭代求解。隐式欧拉法在刚性问题中允许使用较大的步长，但步长过大时，数值耗散也会明显改变轨迹。

### 中点法、修正欧拉法与步长

<figure>
  <img src="/images/game101/22-simulation/p14-midpoint.png" width="572" height="628" loading="lazy" alt="在方向场里先用起点斜率找到半步位置，再按中点斜率从原点前进一步">
  <figcaption>试走半步是为了估计这一段中间的方向。真正更新时，仍从这一步的起点出发。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=14" target="_blank" rel="noopener noreferrer">第 22 讲 · p.14</a></figcaption>
</figure>

中点法用半步处估计的斜率走完整步。修正欧拉法先用起点的斜率预测终点，再把起点和预测终点的斜率取平均。对位置和速度组成的状态，斜率里既有速度，也有加速度。更一般的 Runge–Kutta 方法会在一步内多次估计斜率，经典 RK4 需要四次。

还可以把同一段时间走两遍。一次走一大步，另一次走两个半步。如果两次的终点差得很远，就缩短步长重算。这是自适应步长的一种做法。

对足够光滑的解，显式欧拉法从正确起点走一步的局部误差是 $O(h^2)$。要走完固定时间，步数与 $1/h$ 成正比，累积的全局误差通常为 $O(h)$。比较不同步长时，要看**同一个物理时刻**的结果。

### Verlet 积分与位置约束

在当前时刻，分别向前、向后展开一步。两边的一阶速度项相反，二阶加速度项相同。把两个展开式相加，速度就消掉了。固定步长下得到位置 Verlet 的更新式。

$$
x_{n+1}=x_n+(x_n-x_{n-1})+a_nh^2
$$

上一步走过的位移 $x_n-x_{n-1}$ 保留了惯性。若只知道初始速度，还得构造一个与初始状态一致的上一步位置。匀加速运动可以直接回推，$x_{-1}=x_0-hv_0+\tfrac12a_0h^2$。

例如从静止开始自由落体，取向下为正。若直接令 $x_{-1}=x_0$，第一步就会下落 $gh^2$。用上面的初值，第一步恰好下落 $\tfrac12gh^2$。只差一个初始化，第一步的位移就能差一倍。

要限制绳子的伸长量，可以先用 Verlet 积分预测位置，再把相距过远的两个点拉回允许的距离，固定端保持不动，最后用修正后的位移估计速度。绳长由位置约束控制。

### 刚体运动与流体模拟

拿杯子时，如果知道杯子的质心位置和朝向，就能确定杯把的位置。**刚体**内部各点的距离固定，没必要给每两个点都连一根极硬的弹簧。合力影响质心的运动，力矩改变角动量。同样大小的水平推力，作用线穿过质心或偏离质心，转动效果会很不一样。

杯子倾斜，水会流出来。同一批水在不断更换邻居，描述它的运动可以有两种视角。

<figure>
  <img src="/images/game101/22-simulation/p25-fluid.png" width="1304" height="716" loading="lazy" alt="摄影师跟随同一只鸟运动，或留在固定地点记录先后经过的鸟">
  <figcaption>跟着一只鸟飞，得到它的轨迹。守在同一个位置，得到不同时刻经过这里的鸟的状态。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=25" target="_blank" rel="noopener noreferrer">第 22 讲 · p.25</a></figcaption>
</figure>

- **拉格朗日视角**跟着一小团水走，记录它的位置、速度和携带的物质。
- **欧拉视角**把网格固定在空间里，记录水流经过各个位置时的速度、密度等量。

把水近似成不可压缩流体时，要保持的是随水团运动的局部密度，水团的形状仍然可以改变。课上的[基于位置的方法](https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=24)先预测粒子位置，再检查周围粒子是否挤得过密，根据密度对位置的梯度修正粒子位置。

把上一讲的布料扔进水里。布料上的两个相邻点，下一帧仍由同一根弹簧连接。水里的两粒示踪剂却能越漂越远，原来的位置由别的水补上。要是照搬绳子的做法，把最初相邻的水粒子一直拴在一起，模拟出来的东西就很难流动了。

<figure>
  <img src="/images/game101/22-simulation/p26-mpm.png" width="872" height="552" loading="lazy" alt="物质点法模拟锅里逐渐熔化的兔子，形状随材料状态改变">
  <figcaption>兔子的轮廓会消失，材料还要继续运动。用粒子保存材料信息，就可以让计算用的网格每一步重新建立。 <a href="https://sites.cs.ucsb.edu/~lingqi/teaching/resources/GAMES101_Lecture_22.pdf#page=26" target="_blank" rel="noopener noreferrer">第 22 讲 · p.26</a></figcaption>
</figure>

**物质点法**（MPM）把两种视角合在一起。粒子把质量、动量等传给周围网格节点，在网格上计算受力、更新速度、处理边界，再把更新结果插值回粒子。粒子带着材料状态继续移动。
