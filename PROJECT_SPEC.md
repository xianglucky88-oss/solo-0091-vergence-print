# 融点工房产品规格

从灰阶深度图生成单幅随机点立体图。每行根据双眼距离和遮挡选取等色像素对，并提供约束证据和 PNG。

## 操作和规则

载入示例或选择灰度深度图。调节参考间距、深度幅度和种子后生成点阵。点击图像或调节扫描线滑杆，查看像素对、间距和遮挡状态，再导出 PNG。

输入宽度为 64–1024 像素，高度为 1–768 像素。亮处为近。每行以两眼投影位置确定每眼最近表面，双眼均可见且在图内的候选才能连接。相连像素在同一等价类内取同色。参考间距须小于图宽，深度幅度为 0–48%。

## 运行结构

`index.html` 加载 `ui/main.js`。`domain/` 处理领域规则、状态及数值计算。`ui/` 处理交互、呈现及本地文件输入输出。Node.js 构建检查 JavaScript 模块并将网页复制到 `dist/`，静态服务提供这些文件。业务演示调用与页面相同的领域实现。

| 流程 | 正常结果 | 边界行为 | 模块 |
| --- | --- | --- | --- |
| 深度图读取 | 亮度对应归一化深度并可单独预览 | 拒绝透明或超尺寸图像 | `domain/depth-import.js`、`domain/dimensions.js`、`domain/depth-preview.js` |
| 双眼遮挡 | 单眼遮挡即排除该候选等色关系 | 越过画幅的候选记录为越界 | `domain/disparity.js`、`domain/projection.js`、`domain/visibility.js`、`domain/links.js` |
| 点阵着色 | 同组像素始终同色，相同种子生成相同图像 | 非法调色板、深度或间距被拒绝 | `domain/union.js`、`domain/seed.js`、`domain/colors.js`、`domain/row.js`、`domain/render.js` |
| 扫描线检查 | 返回坐标对、间距和遮挡状态 | 无有效对时仍可检查排除原因 | `domain/inspect.js`、`ui/probe.js`、`ui/scanline.js`、`domain/stats.js` |
