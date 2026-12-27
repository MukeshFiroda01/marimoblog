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
    output += "<p>" + escape(blocks[index]) + "</p>";
    index += 1;
  }
  return {cover: cover, body: output};
};
