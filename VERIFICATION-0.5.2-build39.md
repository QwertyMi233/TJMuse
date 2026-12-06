# 0.5.2 build 39 — 降版本重试

## EAS 重试记录

- 用户要求将显示版本由 0.5.3 统一降至 0.5.2，实际功能代码不回退。
- `package.json`、Expo 配置及 iOS 构建产物路径已统一；关于页面使用包版本自动同步。
- iOS 内部构建号和 Android versionCode 递增为 39，区分旧 0.5.2 build 37 及 0.5.3 build 38，不覆盖历史安装包。
- 保留好课读取、超时、重试保护和新 Logo。本次只验证版本配置与重试云构建，不重复更改业务代码。
- 已逐字节核对 200 个业务代码与资源文件，与 build 38 源码归档一致；原有 254 项测试结果对应的功能实现未变。本次版本配置核对、Android 原生配置同步及网页重新导出均通过。
- 云构建请求使用既有 Expo 账户 qwertymi/tjmuse；用户已授权该目的地上传。源码上传与指纹计算成功，服务仍明确返回本月免费 iOS 构建额度用尽，提示于 2026-12-01 恢复。没有创建构建编号，也未生成新 IPA。
- 实测限制未因显示版本从 0.5.3 降至 0.5.2 而解除。未更改套餐、账户或项目来尝试绕过额度限制。
- 原生 Android 工程已同步为 versionName 0.5.2、versionCode 39，网页演示也已同步；本次没有重新编译 Android 安装包，历史安装包文件保留原版本及原校验值。

## GitHub Actions 完整原生编译

- 用户明确授权使用现有公开仓库 `QwertyMi233/TJMuse` 上传最新源码；仅创建 `codex/ios-0.5.2-build39-20261123` 分支，默认分支未更改。
- 源码提交为 `fb6f1096839b736aa5285beff58b9e7c6df798fa`；401 个上传文件逐个核对 Git blob SHA，与准备的本地快照一致。
- 本机类型检查及 254 项测试通过；GitHub 云端类型检查、测试、iOS 工程生成、CocoaPods 安装、Xcode archive、IPA 验证和上传全部成功。
- [云端运行 45148288607](https://github.com/QwertyMi233/TJMuse/actions/runs/45148288607) 使用 Xcode 27.1（27A9275），全新编译主程序和原生小组件；不是复用旧原生包替换 JS。运行时间为 2026-11-23 17:34–17:55（Asia/Singapore）。
- 已下载 GitHub 构建附件，外层 ZIP 为 16,286,820 字节，SHA-256 `28e33f461ce5834ecc370863c406b86866c43f96f9c048bc51adddc8a5ddf3b0`，与 GitHub artifact digest 一致。
- 当前 IPA：`releases/TJMuse-0.5.2-build39-unsigned.ipa`，16,454,808 字节；SHA-256 `dc51103e4948f30aa5d409c749369eda583327eaa55c96b94dcd31ff8ebf48a4`。下载后已重新运行 `scripts/verify-ipa.py`，结果通过。
- 主程序和 WidgetKit 扩展均为 iPhoneOS ARM64、SDK 27.1、未加密、未签名；应用标识 `com.tjmuse.app`，版本 0.5.2 / build 39，最低 iOS 16.4；扩展标识 `com.tjmuse.app.widgets`。
- 编译记录中的 Logo 原图 SHA-256 `00cee60290b053ce010b7abbbdd2df06165b83ecaacc210a8913c84d046d0ce5` 与当前原图一致；保留全部新图标资源。200 个业务代码和资源文件与 build 38 一致。
- 对应源码快照 `releases/TJMuse-0.5.2-build39-github-source.zip` 共 401 个文件，SHA-256 `8d38c328dff1bbf7949ac119c16c9b65fbe578c2856f3d880d82f390a0471837`；本记录等文档在归档后补充结果，业务代码未变。
- 旧 0.5.2 build 37 IPA 和 0.5.3 build 38 APK 均未覆盖。没有重编 Android，没有升级 Expo 或 GitHub 套餐，没有上传 App Store。
- 编译与静态校验通过不等于真机运行通过。新 IPA 仍需用户自行签名安装；未完成 iPhone 启动、真实账号登录同步及小组件显示的真机回归。
