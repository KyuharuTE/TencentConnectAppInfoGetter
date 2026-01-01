<div align="center">
    <h1> 腾讯互联信息批量获取工具 </h1>

[![Telegram](https://img.shields.io/static/v1?label=Telegram&message=Channel&color=0088cc)](https://t.me/nacho_nya)
[![Telegram](https://img.shields.io/static/v1?label=Telegram&message=Chat&color=0088cc)](https://t.me/nacho_chat)

批量获取安装包在腾讯互联中的 AppId 应用名称 安装包包名 安装包签名 Md5 并提交服务器

</div>

# 简介

这是一个项目来批量获取安装包在腾讯互联中的 AppId 应用名称 安装包包名 安装包签名 Md5 并提交服务器

# 免责声明

-   使用此项目产生的一切后果由使用者承担
-   请勿用于盈利

# 如何使用

1. 安装 `NodeJs` 和 `npm`
2. 在项目文件夹下执行 `npm i`
3. 在项目文件夹中新建一个 apks 文件夹, 并将需要处理的 apk 文件放入
4. 修改 `index.js` 中 `159` 行中的 `hostname` 为你后端的域名
5. 在项目文件夹下输入 `node ./index.js`
