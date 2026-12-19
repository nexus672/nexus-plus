import { useEffect } from "react";
import { SITE_URL } from "../content";
import type { PageSEO } from "../content/types";

function setMetaTag(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, value);
    }
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonicalLink(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export function usePageSEO({ title, description, path, type = "website" }: PageSEO) {
  useEffect(() => {
    const normalizedPath = path === "/" ? "/" : path.startsWith("/") ? path : `/${path}`;
    const url = `${SITE_URL}${normalizedPath}`;

    document.title = title;
    setMetaTag('meta[name="description"]', { name: "description" }, description);
    setCanonicalLink(url);
    setMetaTag('meta[property="og:title"]', { property: "og:title" }, title);
    setMetaTag('meta[property="og:description"]', { property: "og:description" }, description);
    setMetaTag('meta[property="og:url"]', { property: "og:url" }, url);
    setMetaTag('meta[property="og:type"]', { property: "og:type" }, type);
  }, [title, description, path, type]);
}
