# 融点工房

从灰阶深度图生成单幅随机点立体图。每行根据双眼距离和遮挡选取等色像素对，并提供约束证据和 PNG。

## 本地启动

需要 Node.js 20 或更高版本及 npm。Linux 可运行，界面采用原生 JavaScript、HTML、CSS，运行不需要安装第三方 npm 包。

```sh
npm run build
npm start
```

浏览器打开 `http://127.0.0.1:8080`。用 `PORT=8081 npm start` 可更换端口。

## 操作

载入示例或选择灰度深度图。调节参考间距、深度幅度和种子后生成点阵。点击图像或调节扫描线滑杆，查看像素对、间距和遮挡状态，再导出 PNG。

## 业务演示

```sh
npm run demo
npm run fine-demo
```

演示以小规模素材验证领域流程与错误处理；`fine-demo` 专门验证精细制版的连续条带遮挡、整点覆盖、前景优先选择与双印色类约束。专用测试套件留待后续开发。更多规则和入口见 [PROJECT_SPEC.md](PROJECT_SPEC.md)。
