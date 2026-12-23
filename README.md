# 玄机六爻

离线版周易 / 六爻排盘与解卦 Android 应用，包名 `com.xuanji.liuyao`，版本 3.2（versionCode 7）。

应用本体是一个 WebView 壳 + 纯前端离线资源：所有排盘算法、典籍数据、界面样式都在 `app/src/main/assets/`，不请求网络。

## 功能

- **六爻纳甲**：三枚铜钱摇六次起卦，纳甲、世应、六亲、六神
- **梅花易数**：时间 / 报数起卦，体用生克
- **小六壬**：三宫定吉凶
- **灵棋经**：十二棋掷卦，一百二十五卦
- **周易卦签**：六十四签卦辞断事
- **四柱八字**：排年月日时、十神喜用
- **时家奇门**：九宫八门九星
- **今日黄历**：建除十二神、宜忌冲煞
- **卦典**：六十四卦原文全录
- **学堂**：起卦与断卦入门
- **每日一卦**

## 结构

```
app/src/main/
├── AndroidManifest.xml
├── java/com/xuanji/liuyao/MainActivity.java   # WebView 壳
├── res/                                        # 图标、启动图、主题与字符串
└── assets/
    ├── index.html      # 页面与样式
    ├── app.js          # 交互与界面逻辑
    ├── engine.js       # 干支历引擎：四柱、旬空、农历、节气（1900–2100 查表）
    ├── data.js         # 节气表、农历月首表、六十四卦等基础数据
    └── data2.js        # 灵棋经 125 卦 + 易传全文
```

前端资源也可以直接在浏览器里打开 `app/src/main/assets/index.html` 预览。

## 构建 APK

### 方式一：Gradle

用 Android Studio 打开本目录，或执行：

```sh
./gradlew assembleDebug
# 产物：app/build/outputs/apk/debug/app-debug.apk
```

### 方式二：apktool + apksigner（无需 Gradle）

在装有 `apktool`、`apksigner` 与 JDK 的环境里：

```sh
sh rebuild.sh
```

`rebuild.sh` 会生成一份新的调试签名密钥并重新打包签名，产物为 `dist/xuanji-liuyao.apk`。注意：新签名与原安装包的签名不同，手机上需先卸载旧版再安装。

## 数据与致谢

`engine.js` 中的节气表与农历月首表由 lunar-python（寿星天文历算法）离线生成，覆盖 1900–2100；JS 端仅做查表，无近似计算。

## 隐私

无网络权限、无账号、无数据采集，所有计算在设备本地完成。仅申请 `VIBRATE` 权限用于摇卦反馈。

## 许可证

MIT，见 [LICENSE](LICENSE)。
