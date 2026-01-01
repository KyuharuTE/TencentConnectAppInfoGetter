import fs from "fs";
import path from "path";
import ApkParser from "node-apk-parser";
import AdmZip from "adm-zip";
import crypto from "crypto";
import forge from "node-forge";
import https from "https";
import querystring from "querystring";
import * as readline from "readline";
import fetch from "node-fetch"; // 需要先 npm i node-fetch

const rl = readline.createInterface({
	input: process.stdin,
	output: process.stdout,
});

// ========== 工具函数 ==========

// 获取 APK 签名 MD5
function getApkSignatureMd5(apkPath) {
	const zip = new AdmZip(apkPath);
	const entries = zip.getEntries();

	for (const entry of entries) {
		if (
			entry.entryName.startsWith("META-INF/") &&
			entry.entryName.endsWith(".RSA")
		) {
			const data = entry.getData();
			try {
				const derBinary = data.toString("binary");
				const p7 = forge.pkcs7.messageFromAsn1(
					forge.asn1.fromDer(derBinary)
				);
				if (p7.certificates && p7.certificates.length > 0) {
					const cert = p7.certificates[0];
					const der = forge.asn1
						.toDer(forge.pki.certificateToAsn1(cert))
						.getBytes();
					return crypto
						.createHash("md5")
						.update(Buffer.from(der, "binary"))
						.digest("hex");
				}
			} catch {
				continue;
			}
		}
	}
	return null;
}

// 从应用宝获取真实应用名称
async function getAppNameFromYyb(pkg_name) {
	try {
		const res = await fetch(`https://sj.qq.com/appdetail/${pkg_name}`);
		const html = await res.text();
		const match = html.match(
			/<script id="__NEXT_DATA__" type="application\/json" crossorigin="anonymous">([\s\S]*?)<\/script>/
		);
		if (!match) return null;

		const json = JSON.parse(match[1]);
		const itemData =
			json?.props?.pageProps?.dynamicCardResponse?.data?.components?.[1]
				?.data?.itemData?.[0];

		if (itemData?.name) {
			return itemData.name;
		}
	} catch (err) {
		console.error("应用宝获取应用名称失败:", err.message);
	}
	return null;
}

// 获取 App 名称（多重兜底）
async function getAppName(reader, manifest) {
	let app_name = null;

	// ① 先尝试 manifest
	if (manifest.application.label) {
		try {
			app_name = reader.readResourceValue(manifest.application.label);
		} catch {
			app_name = manifest.application.label;
		}
	}

	// ② 如果是 resourceId，走 应用宝
	if (app_name && app_name.toString().startsWith("resourceId:")) {
		const pkg_name = manifest.package;
		const yybName = await getAppNameFromYyb(pkg_name);
		if (yybName) {
			app_name = yybName;
		} else {
			// ③ 最后兜底用户输入
			app_name = await new Promise((resolve) => {
				rl.question(
					`未能解析到应用名称(${app_name})，请输入应用名称: `,
					(answer) => {
						resolve(answer || "未知应用");
					}
				);
			});
		}
	}

	return app_name;
}

// 获取 APK 信息
async function getApkInfo(apkPath) {
	return new Promise(async (resolve, reject) => {
		try {
			const reader = ApkParser.readFile(apkPath);
			const manifest = reader.readManifestSync();

			const app_name = await getAppName(reader, manifest);
			const signature_md5 = getApkSignatureMd5(apkPath);

			// 获取 AppId（只取数字）
			let appid = null;
			const activities = manifest.application.activities || [];
			for (const activity of activities) {
				const intentFilters = activity.intentFilters || [];
				for (const filter of intentFilters) {
					const dataArray = filter.data || [];
					for (const data of dataArray) {
						const scheme = data.scheme;
						if (scheme && scheme.startsWith("tencent")) {
							const match = scheme.match(/\d+/);
							if (match) {
								appid = match[0]; // 只保留纯数字
								break;
							}
						}
					}
					if (appid) break;
				}
				if (appid) break;
			}

			resolve({ manifest, signature_md5, appid, app_name });
		} catch (err) {
			reject(err);
		}
	});
}

// 提交信息到服务器
function submitToServer({ app_name, appid, package_name, signature_md5 }) {
	const params = querystring.stringify({
		name: app_name,
		appid: appid,
		pkg_name: package_name,
		pkg_sign: signature_md5,
	});
	const url = `https://hostname/appid/add?${params}`;

	https
		.get(url, (res) => {
			let data = "";
			res.on("data", (chunk) => (data += chunk));
			res.on("end", () => {
				console.log("提交结果:", data);
			});
		})
		.on("error", (err) => {
			console.error("提交失败:", err.message);
		});
}

// 处理单个 APK
async function processApk(apkPath) {
	try {
		const { manifest, signature_md5, appid, app_name } = await getApkInfo(
			apkPath
		);
		const package_name = manifest.package;

		console.log("\n============================");
		console.log("APK 文件:", apkPath);
		console.info("App 名称:", app_name);
		console.info("包名:", package_name);
		console.info("签名 MD5:", signature_md5);
		console.info("AppId:", appid || "未找到");

		return new Promise((resolve) => {
			submitToServer({
				app_name,
				appid,
				package_name,
				signature_md5,
			});
			resolve();
		});
	} catch (err) {
		console.error("读取 APK 信息失败:", err);
	}
}

// 主流程
async function main() {
	const apkDir = "./apks";
	if (!fs.existsSync(apkDir)) {
		console.error("目录不存在:", apkDir);
		rl.close();
		return;
	}

	const apkFiles = fs
		.readdirSync(apkDir)
		.filter((f) => f.endsWith(".apk"))
		.map((f) => path.join(apkDir, f));

	if (apkFiles.length === 0) {
		console.error("未找到 APK 文件");
		rl.close();
		return;
	}

	for (const apkPath of apkFiles) {
		await processApk(apkPath);
	}

	console.log("\n所有 APK 已处理完成！");
	rl.close();
}

main();
