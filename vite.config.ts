import { defineConfig, loadEnv } from "vite";
import type { HtmlTagDescriptor } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readdir, rm } from "node:fs/promises";
async function prune(dir: string): Promise<void> {
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const path = `${dir}/${entry.name}`;
		if (entry.isDirectory()) await prune(path);
		else if (entry.name.endsWith(".tmp") || (entry.name.endsWith(".json") && entry.name !== "manifest.json")) await rm(path);
	}
}
function analyticsScripts(env: Record<string, string>): HtmlTagDescriptor[] {
	const scripts: HtmlTagDescriptor[] = [];
	const trackerUrl = env.VITE_ANALYTICS_SCRIPT_URL?.trim();
	if (trackerUrl) {
		const src = new URL(trackerUrl);
		if (src.protocol !== "https:") throw new Error("VITE_ANALYTICS_SCRIPT_URL must use HTTPS");
		scripts.push({
			tag: "script",
			attrs: {
				src: src.href,
				defer: true,
				"data-exclude-search": "true",
				"data-exclude-hash": "true",
				"data-do-not-track": "true",
				...(env.VITE_UMAMI_WEBSITE_ID && { "data-website-id": env.VITE_UMAMI_WEBSITE_ID }),
				...(env.VITE_ANALYTICS_DOMAINS && { "data-domains": env.VITE_ANALYTICS_DOMAINS })
			},
			injectTo: "head"
		});
	}

	const gaId = env.VITE_GA_MEASUREMENT_ID?.trim();
	if (gaId) {
		if (!/^G-[A-Z0-9]+$/.test(gaId)) throw new Error("VITE_GA_MEASUREMENT_ID must be a GA4 measurement ID");
		const id = JSON.stringify(gaId);
		scripts.push(
			{
				tag: "script",
				attrs: { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${gaId}` },
				injectTo: "head"
			},
			{
				tag: "script",
				children: `window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }
gtag('js', new Date());
gtag('config', ${id}, {
	send_page_view: false,
	page_location: location.origin + location.pathname,
	page_referrer: ''
});
gtag('event', 'page_view');`,
				injectTo: "head"
			}
		);
	}
	return scripts;
}

export default defineConfig(({ mode }) => ({
	plugins: [
		react(),
		tailwindcss(),
		{
			name: "analytics",
			apply: "build",
			transformIndexHtml: () => analyticsScripts(loadEnv(mode, process.cwd()))
		},
		{
			name: "compressed-data-only",
			async closeBundle() {
				await prune("dist/data");
			}
		}
	],
	build: {
		rollupOptions: {
			output: {
				manualChunks(id) {
					if (id.includes("echarts") || id.includes("zrender")) return "charts";
					if (id.includes("motion")) return "motion";
				}
			}
		}
	}
}));
