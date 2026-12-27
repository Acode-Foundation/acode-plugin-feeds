import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import * as esbuild from "esbuild";
import JSZip from "jszip";

const PORT = 5510;
const serve = process.argv.includes("--serve");
const manifest = JSON.parse(await fs.readFile("plugin.json", "utf8"));

const options = {
	entryPoints: ["src/main.tsx"],
	outfile: manifest.main,
	bundle: true,
	minify: !serve,
	charset: "utf8",
	format: "iife",
	target: ["chrome90", "safari15"],
	jsx: "automatic",
	define: {
		"process.env.NODE_ENV": JSON.stringify(
			serve ? "development" : "production",
		),
	},
	loader: { ".css": "text", ".svg": "base64" },
	logLevel: "info",
	plugins: [
		{
			name: "pack",
			setup(build) {
				build.onEnd(async ({ errors }) => {
					if (!errors.length) await pack();
				});
			},
		},
	],
};

if (serve) {
	const context = await esbuild.context(options);
	await context.watch();
	http.createServer(sendZip).listen(PORT, () => {
		for (const { address, family, internal } of Object.values(
			os.networkInterfaces(),
		).flat()) {
			if (family === "IPv4" && !internal)
				console.log(`Install in Acode: http://${address}:${PORT}/plugin.zip`);
		}
	});
} else {
	await esbuild.build(options);
}

async function pack() {
	const zip = new JSZip();
	for (const file of [
		"plugin.json",
		"LICENSE",
		manifest.main,
		manifest.icon,
		manifest.readme,
		manifest.changelogs,
	]) {
		zip.file(file, await fs.readFile(file));
	}
	await fs.writeFile(
		"plugin.zip",
		await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }),
	);
	console.log("plugin.zip written");
}

async function sendZip(request, response) {
	if (request.url !== "/plugin.zip") {
		response.writeHead(404).end();
		return;
	}
	response.setHeader("Access-Control-Allow-Origin", "*");
	response.setHeader("Cache-Control", "no-store");
	response.setHeader("Content-Type", "application/zip");
	response.end(await fs.readFile("plugin.zip"));
}
