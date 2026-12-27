# Raster Peel

点选灯塔上的一个像素，追踪它背后的三角形、被挡住的片元和四个采样点的颜色。

[在线追踪像素](https://yyiixxin-maker.github.io/raster-peel/) · [下载单文件演示](https://github.com/yyiixxin-maker/raster-peel/raw/refs/heads/main/docs/index.html) · [English](README.en.md) · [管线与计算](PIPELINE.md) · [示例 OBJ](models/buoy.obj)

[![灯塔岛模型和可逐像素追踪的光栅化管线](docs/preview.png)](https://yyiixxin-maker.github.io/raster-peel/)

TypeScript 实现的 CPU 三角形光栅化器。灯塔、码头、船和树共 5,459 个三角形，由 [场景生成器](src/scenes.ts) 构造。Canvas 只显示像素、标记和放大镜。裁剪、覆盖测试、可见性、阴影和着色都能脱离浏览器运行。

## 三个可以动手验证的问题

1. **为什么红白边界会出现第三种颜色？** 打开演示，初始选点落在灯塔条纹交界附近。切换采样点 1–4，对照颜色、三角形编号和深度。关闭 4× MSAA，看边缘怎样变化。
2. **看不见的面花了多少代价？** 在「过度绘制」视图中点选深红区域。数字表示同一采样位置参与深度测试的片元数。列表按提交顺序区分未通过、曾经可见但后来被覆盖、最终可见。
3. **为什么棋盘会弯折？** 切换「透视棋盘」，选择地面，开关透视校正。两种方式共用同一深度缓冲。变化来自 UV 的插值。

![依次为着色、线框、法线、深度和过度绘制](docs/passes.png)

从左至右依次为着色、线框、法线、深度和过度绘制。拖动旋转，用方向键逐像素移动。选择 OBJ 可加载本机模型，PNG 导出会排除选框和操作按钮。

## 复现

Node.js 22.2+，推荐 24。运行时无需 npm 依赖。构建使用锁定版本的 TypeScript 和 esbuild。

```sh
npm ci
npm test
npm run build
npm run passes
npm run passes -- models/buoy.obj
```

`docs/index.html` 可直接双击打开。后两条命令在 Node 中输出 `dist/passes.png` 和 `dist/import.png`。352 × 352、4× MSAA 的默认灯塔测试场景中，160,994 个采样位置有覆盖，共执行 1,015,365 次相机深度测试。计数不含光源的阴影贴图，视角和分辨率都会改变结果。

## 从代码读到像素

- [clip.ts](src/clip.ts) 在齐次空间裁剪六个平面，携带输入三角形的三个基向量，裁剪后仍能还原原顶点权重。
- [raster.ts](src/raster.ts) 使用子像素网格、左上填充规则、增量边函数和逐采样点深度测试。检查器按需回放选点，不保存整帧的遮挡历史。
- [shade.ts](src/shade.ts) 实现透视校正、正交阴影贴图、四邻域阴影比较和多采样合成。
- [pipeline.test.ts](tests/pipeline.test.ts) 用射线与平面的交点复查深度，用逐点回放复查批量渲染，并测试裁剪边界、纹理插值和 OBJ 解析。

OBJ 支持 `v`、`vt`、正负索引与凸多边形扇形拆分，上限 2 MB 和 12,000 个三角形。使用平面法线和内置材质。拖动时临时降采样，释放后恢复完整渲染。暂不支持透明排序、材质贴图文件和凹多边形分解。
