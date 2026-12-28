window.NX_articleImages = function(body) {
  const blocks = String(body || "").trim().split(/\n\s*\n/);
  const parsed = blocks.map(function(block) {
    const match = /^!\[([^\]]*)\]\(((?:https:\/\/|assets\/)[^\s)]+)(?:\s+"([^"]*)")?\)(?:\{width=(\d{1,4}) height=(\d{1,4})\})?$/.exec(block.trim());
    if (!match) return null;
    let url;
    const width = match[4] ? Number(match[4]) : null;
    const height = match[5] ? Number(match[5]) : null;
    if ((width === null) !== (height === null) || (width !== null && (width < 1 || width > 8192 || height < 1 || height > 8192))) return null;
    const localAsset = match[2].startsWith("assets/");
    if (localAsset) {
      const localPath = match[2].slice("assets/".length);
      const segments = localPath.split("/");
      if (!/^editorial\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(localPath)) return null;
      if (segments.some(function(segment) { return !segment || segment === "." || segment === ".."; })) return null;
      if (/[\\\\?#%]/.test(match[2])) return null;
    }
    try { url = new URL(match[2], document.baseURI); } catch (error) { return null; }
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    if (localAsset && (url.origin !== location.origin || !url.pathname.includes("/assets/") || !url.pathname.includes("/assets/editorial/") || url.search || url.hash)) return null;
    const mode = /^(cover|gallery):\s*/i.exec(match[1]);
    return {
      mode: mode ? mode[1].toLowerCase() : "figure",
      alt: mode ? match[1].slice(mode[0].length) : match[1],
      url: url.href,
      caption: match[3] || "",
      width: width,
      height: height
    };
  });
  const dimensions = function(item) {
    return item.width && item.height ? ' width="' + item.width + '" height="' + item.height + '"' : "";
  };
  const escape = function(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function(char) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char];
    });
  };
  const inlineMarkdown = function(value) {
    const source = String(value || "");
    const pattern = /(\x60[^\x60]+\x60|\[[^\]]+\]\(https:\/\/[^\s)]+\)|\*\*.+?\*\*|(?<!\*)\*[^*\n]+\*(?!\*))/g;
    let output = "", cursor = 0, match;
    while ((match = pattern.exec(source)) !== null) {
      output += escape(source.slice(cursor, match.index));
      const token = match[0];
      if (token[0] === "\x60") {
        output += "<code>" + escape(token.slice(1, -1)) + "</code>";
      } else if (token[0] === "[") {
        const link = /^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/.exec(token);
        let safe = false;
        if (link) {
          try {
            const target = new URL(link[2]);
            safe = target.protocol === "https:" && !!target.hostname && !target.username && !target.password;
          } catch (error) {}
        }
        output += safe
          ? '<a href="' + escape(link[2]) + '" target="_blank" rel="noopener noreferrer">' + escape(link[1]) + "</a>"
          : escape(token);
      } else if (token.startsWith("**")) {
        output += "<strong>" + escape(token.slice(2, -2)) + "</strong>";
      } else {
        output += "<em>" + escape(token.slice(1, -1)) + "</em>";
      }
      cursor = match.index + token.length;
    }
    return output + escape(source.slice(cursor));
  };
  const markdownBlock = function(chunk) {
    const value = String(chunk || "").trim();
    if (!value) return "";
    const heading = /^(#{1,6})\s+([\s\S]+?)\s*#*$/.exec(value);
    if (heading) {
      const level = heading[1].length;
      return "<h" + level + ">" + inlineMarkdown(heading[2]) + "</h" + level + ">";
    }
    const lines = value.split(/\r?\n/);
    const unordered = lines.map(line => /^\s*[-*+]\s+(.+)$/.exec(line));
    const ordered = lines.map(line => /^\s*\d+[.)]\s+(.+)$/.exec(line));
    if (lines.length && unordered.every(Boolean)) {
      return "<ul>" + unordered.map(item => "<li>" + inlineMarkdown(item[1]) + "</li>").join("") + "</ul>";
    }
    if (lines.length && ordered.every(Boolean)) {
      return "<ol>" + ordered.map(item => "<li>" + inlineMarkdown(item[1]) + "</li>").join("") + "</ol>";
    }
    if (lines.length && lines.every(line => /^\s*>\s?/.test(line))) {
      return "<blockquote><p>" + inlineMarkdown(lines.map(line => line.replace(/^\s*>\s?/, "")).join(" ")) + "</p></blockquote>";
    }
    return "<p>" + inlineMarkdown(value).replace(/\n/g, "<br>") + "</p>";
  };

  let cover = "";
  let output = "";
  for (let index = 0; index < blocks.length;) {
    const item = parsed[index];
    if (item && item.mode === "cover" && !cover) {
      cover = '<img class="article-cover" src="' + escape(item.url) + '" alt="' + escape(item.alt) + '"' + dimensions(item) + ' fetchpriority="high" decoding="async" referrerpolicy="no-referrer">';
      index += 1;
      continue;
    }
    if (item && item.mode === "gallery") {
      const group = [];
      while (index < blocks.length && parsed[index] && parsed[index].mode === "gallery") group.push(parsed[index++]);
      output += '<div class="article-gallery" role="group" aria-label="Image gallery">' + group.map(function(image) {
        return '<figure class="article-figure"><img src="' + escape(image.url) + '" alt="' + escape(image.alt) + '"' + dimensions(image) + ' loading="lazy" decoding="async" referrerpolicy="no-referrer">' +
          (image.caption ? "<figcaption>" + escape(image.caption) + "</figcaption>" : "") + "</figure>";
      }).join("") + "</div>";
      continue;
    }
    if (item && item.mode === "figure") {
      output += '<figure class="article-figure"><img src="' + escape(item.url) + '" alt="' + escape(item.alt) + '"' + dimensions(item) + ' loading="lazy" decoding="async" referrerpolicy="no-referrer">' +
        (item.caption ? "<figcaption>" + escape(item.caption) + "</figcaption>" : "") + "</figure>";
      index += 1;
      continue;
    }
    output += markdownBlock(blocks[index]);
    index += 1;
  }
  return {cover: cover, body: output};
};
