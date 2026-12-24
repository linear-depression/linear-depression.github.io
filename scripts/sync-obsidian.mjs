import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const VAULT_DIR = process.env.OBSIDIAN_VAULT_DIR || '/home/lineardepression/vaultge';
const BLOG_DIR = process.env.OBSIDIAN_BLOG_DIR || path.join(VAULT_DIR, 'Blog');
const CONTENT_DIR = path.resolve(process.cwd(), 'src/content/posts');
const ASSETS_DIR = path.join(CONTENT_DIR, '_assets');
const PROFILE_OUT = path.resolve(process.cwd(), 'src/data/profile.json');
const PUBLIC_IMAGES_DIR = path.resolve(process.cwd(), 'public/images');
const PUBLIC_MEDIA_DIR = path.resolve(process.cwd(), 'public/media');
const PUBLIC_OG_DIR = path.resolve(process.cwd(), 'public/og');

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif']);
const OG_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v']);
const VIDEO_MIME = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};
const ALLOWED_CATEGORIES = new Set(['math', 'benchmark', 'training', 'eval', 'project', 'note']);

function slugify(str) {
  return str
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'post';
}

function walkMarkdown(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkMarkdown(full, results);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      results.push(full);
    }
  }
  return results;
}

function buildVaultFileIndex(dir, index = new Map()) {
  if (!fs.existsSync(dir)) return index;
  const skipDirs = new Set(['.obsidian', '.git', 'node_modules', '.trash', '.copilot-index']);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      buildVaultFileIndex(full, index);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (IMAGE_EXTS.has(ext) || VIDEO_EXTS.has(ext)) {
        const key = entry.name.toLowerCase();
        if (!index.has(key)) index.set(key, full);
      }
    }
  }
  return index;
}

function resolveImage(rawTarget, noteDir, vaultImageIndex) {
  const stripped = rawTarget
    .trim()
    .replace(/^!?\[\[|\]\]$/g, '')
    .split('|')[0]
    .trim();
  if (!stripped) return null;

  const cleaned = decodeURIComponent(stripped);
  const candidates = [
    path.resolve(noteDir, cleaned),
    path.resolve(BLOG_DIR, cleaned),
    path.resolve(VAULT_DIR, cleaned),
  ];
  for (const cand of candidates) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
      return cand;
    }
  }
  const base = path.basename(cleaned).toLowerCase();
  return vaultImageIndex.get(base) || null;
}

function transformOutsideCodeBlocks(markdown, transformFn) {
  const segments = markdown.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return segments
    .map((seg, i) => (i % 2 === 1 ? seg : transformFn(seg)))
    .join('');
}

function formatDateYMD(input, fallbackDate) {
  if (input instanceof Date && !Number.isNaN(input.valueOf())) {
    return input.toISOString().slice(0, 10);
  }
  if (typeof input === 'string' && input.trim()) {
    const parsed = new Date(input.trim());
    if (!Number.isNaN(parsed.valueOf())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return fallbackDate.toISOString().slice(0, 10);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineMarkdownToHtml(text) {
  let out = escapeHtml(text);
  // Links: [label](url)
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    const safeUrl = url.trim();
    const isExt = /^https?:\/\//i.test(safeUrl);
    return `<a href="${safeUrl}"${isExt ? ' target="_blank" rel="noreferrer"' : ''}>${label}</a>`;
  });
  // Inline code
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Italic
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

function syncProfile(vaultImageIndex) {
  const profilePath = path.join(BLOG_DIR, '_profile.md');
  if (!fs.existsSync(profilePath)) {
    console.warn(`  [warn] No _profile.md found in ${BLOG_DIR}; keeping existing profile.json`);
    return false;
  }

  const raw = fs.readFileSync(profilePath, 'utf8');
  const parsed = matter(raw);
  const fm = parsed.data || {};
  const lines = parsed.content.split(/\r?\n/);

  let bodyAvatarTarget = '';
  const bioLines = [];
  const points = [];
  const bodyLinks = [];
  let inLinksSection = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Detect headings (e.g. "## Links" section for custom links)
    const heading = trimmed.match(/^#{1,6}\s+(.+)$/);
    if (heading) {
      inLinksSection = heading[1].trim().toLowerCase() === 'links';
      continue;
    }

    // Detect pasted Obsidian image embed in body: ![[photo.png]]
    const obsImg = trimmed.match(/^!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/);
    if (obsImg) {
      if (!bodyAvatarTarget) bodyAvatarTarget = obsImg[1].trim();
      continue;
    }

    // Detect standard Markdown image in body: ![alt](photo.png)
    const mdImg = trimmed.match(/^!\[[^\]]*\]\(([^)]+)\)$/);
    if (mdImg) {
      if (!bodyAvatarTarget) bodyAvatarTarget = mdImg[1].trim();
      continue;
    }

    // Bullet points (- or *)
    const bullet = trimmed.match(/^[-*]\s+(.+)$/);
    if (bullet) {
      if (inLinksSection) {
        const mdLink = bullet[1].trim().match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (mdLink) {
          const href = mdLink[2].trim();
          bodyLinks.push({
            label: mdLink[1].trim(),
            href,
            external: /^https?:\/\//i.test(href),
          });
        }
      } else {
        points.push(inlineMarkdownToHtml(bullet[1].trim()));
      }
      continue;
    }

    if (!inLinksSection) {
      bioLines.push(inlineMarkdownToHtml(trimmed));
    }
  }

  // Resolve and copy avatar image if provided in frontmatter or body
  const avatarSource =
    (typeof fm.avatar === 'string' && fm.avatar.trim()) || bodyAvatarTarget || '';

  // Remove old synced avatar files first
  if (fs.existsSync(PUBLIC_IMAGES_DIR)) {
    for (const f of fs.readdirSync(PUBLIC_IMAGES_DIR)) {
      if (f.startsWith('avatar.')) {
        fs.rmSync(path.join(PUBLIC_IMAGES_DIR, f), { force: true });
      }
    }
  }

  let avatarPublicPath = '';
  if (avatarSource) {
    if (/^https?:\/\//i.test(avatarSource)) {
      avatarPublicPath = avatarSource;
    } else {
      const resolved = resolveImage(avatarSource, BLOG_DIR, vaultImageIndex);
      if (resolved) {
        fs.mkdirSync(PUBLIC_IMAGES_DIR, { recursive: true });
        const ext = path.extname(resolved).toLowerCase();
        const destName = `avatar${ext}`;
        fs.copyFileSync(resolved, path.join(PUBLIC_IMAGES_DIR, destName));
        avatarPublicPath = `images/${destName}`;
      } else {
        console.warn(`  [warn] Profile avatar not found: ${avatarSource}`);
      }
    }
  }

  const name = typeof fm.name === 'string' && fm.name.trim() ? fm.name.trim() : 'Your Name';
  const footerName =
    typeof fm.footerName === 'string' ? fm.footerName.trim() : name;
  const role = typeof fm.role === 'string' ? fm.role.trim() : '';

  const links = [];
  // 1. Flat Obsidian-Properties-friendly fields (github, email, scholar, huggingface, x, linkedin, rss)
  const flatLinkDefs = [
    ['github', 'GitHub'],
    ['scholar', 'Scholar'],
    ['huggingface', 'Hugging Face'],
    ['x', 'X'],
    ['linkedin', 'LinkedIn'],
  ];
  for (const [key, label] of flatLinkDefs) {
    if (typeof fm[key] === 'string' && fm[key].trim()) {
      const href = fm[key].trim();
      links.push({ label, href, external: /^https?:\/\//i.test(href) });
    }
  }
  if (typeof fm.email === 'string' && fm.email.trim()) {
    const rawEmail = fm.email.trim();
    const href = rawEmail.startsWith('mailto:') ? rawEmail : `mailto:${rawEmail}`;
    links.push({ label: 'Email', href, external: false });
  }
  if (fm.rss === true) {
    links.push({ label: 'RSS', href: 'rss.xml', external: false });
  }
  // 2. Optional YAML links array (backwards compatible)
  if (Array.isArray(fm.links)) {
    for (const l of fm.links) {
      if (l && typeof l.label === 'string' && typeof l.href === 'string') {
        const href = l.href.trim();
        links.push({
          label: l.label.trim(),
          href,
          external: typeof l.external === 'boolean' ? l.external : /^https?:\/\//i.test(href),
        });
      }
    }
  }
  // 3. Optional "## Links" markdown list in body
  links.push(...bodyLinks);

  const profileData = {
    name,
    footerName,
    role,
    bioHtml: bioLines.join(' '),
    avatar: avatarPublicPath,
    siteTitle:
      typeof fm.siteTitle === 'string' && fm.siteTitle.trim()
        ? fm.siteTitle.trim()
        : `${name}${role ? ` — ${role}` : ''}`,
    siteDescription:
      typeof fm.siteDescription === 'string' && fm.siteDescription.trim()
        ? fm.siteDescription.trim()
        : bioLines.join(' ').replace(/<[^>]+>/g, ''),
    pointsHtml: points,
    links,
  };

  fs.mkdirSync(path.dirname(PROFILE_OUT), { recursive: true });
  fs.writeFileSync(PROFILE_OUT, `${JSON.stringify(profileData, null, 2)}\n`, 'utf8');
  return true;
}

function main() {
  if (!fs.existsSync(BLOG_DIR)) {
    console.error(`Obsidian blog folder not found: ${BLOG_DIR}`);
    process.exit(1);
  }

  const vaultImageIndex = buildVaultFileIndex(VAULT_DIR);
  const syncedProfile = syncProfile(vaultImageIndex);

  const mdFiles = walkMarkdown(BLOG_DIR);

  // Pass 1: parse frontmatter, skip drafts, build published wikilink map
  const posts = [];
  const publishedMap = new Map();

  for (const filePath of mdFiles) {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = matter(raw);
    const fm = parsed.data || {};

    if (fm.draft === true || fm.publish === false) {
      continue;
    }

    const stem = path.basename(filePath, '.md');
    const title = typeof fm.title === 'string' && fm.title.trim() ? fm.title.trim() : stem;
    const slug = slugify(typeof fm.slug === 'string' && fm.slug.trim() ? fm.slug.trim() : stem);
    const stat = fs.statSync(filePath);
    const date = formatDateYMD(fm.date, stat.mtime);

    const rawCat = typeof fm.category === 'string' ? fm.category.toLowerCase().trim() : 'note';
    const category = ALLOWED_CATEGORIES.has(rawCat) ? rawCat : 'note';
    const status = fm.status === 'working' ? 'working' : 'complete';

    const cleanFm = {
      title,
      ...(fm.description ? { description: String(fm.description).trim() } : {}),
      date,
      ...(fm.updated ? { updated: formatDateYMD(fm.updated, stat.mtime) } : {}),
      category,
      status,
      pinned: Boolean(fm.pinned),
      ...(fm.metric ? { metric: String(fm.metric).trim() } : {}),
      ...(fm.repo ? { repo: String(fm.repo).trim() } : {}),
      draft: false,
    };

    posts.push({
      filePath,
      noteDir: path.dirname(filePath),
      stem,
      slug,
      rawImage: typeof fm.image === 'string' ? fm.image.trim() : '',
      frontmatter: cleanFm,
      content: parsed.content,
    });

    publishedMap.set(stem.toLowerCase(), slug);
    publishedMap.set(title.toLowerCase(), slug);
    publishedMap.set(slug.toLowerCase(), slug);
  }

  // Clean output directories and Astro's local content cache so removed/drafted posts never linger
  fs.rmSync(CONTENT_DIR, { recursive: true, force: true });
  fs.mkdirSync(CONTENT_DIR, { recursive: true });
  fs.writeFileSync(path.join(CONTENT_DIR, '.gitkeep'), '', 'utf8');
  fs.rmSync(PUBLIC_MEDIA_DIR, { recursive: true, force: true });
  fs.rmSync(PUBLIC_OG_DIR, { recursive: true, force: true });
  fs.rmSync(path.resolve(process.cwd(), '.astro/data-store.json'), { force: true });
  fs.rmSync(path.resolve(process.cwd(), 'node_modules/.astro/data-store.json'), { force: true });

  let copiedImages = 0;
  let copiedVideos = 0;

  // Pass 2: transform embeds, wikilinks, and write clean Astro Markdown
  for (const post of posts) {
    const postAssetDir = path.join(ASSETS_DIR, post.slug);
    const postMediaDir = path.join(PUBLIC_MEDIA_DIR, post.slug);
    let firstRasterImageSrc = '';

    const copyAsset = (srcPath) => {
      fs.mkdirSync(postAssetDir, { recursive: true });
      const ext = path.extname(srcPath).toLowerCase();
      const base = slugify(path.basename(srcPath, ext));
      const destName = `${base}${ext}`;
      const destPath = path.join(postAssetDir, destName);
      fs.copyFileSync(srcPath, destPath);
      copiedImages += 1;
      if (!firstRasterImageSrc && OG_IMAGE_EXTS.has(ext)) {
        firstRasterImageSrc = srcPath;
      }
      return `./_assets/${post.slug}/${destName}`;
    };

    const copyVideo = (srcPath) => {
      fs.mkdirSync(postMediaDir, { recursive: true });
      const ext = path.extname(srcPath).toLowerCase();
      const base = slugify(path.basename(srcPath, ext));
      const destName = `${base}${ext}`;
      const destPath = path.join(postMediaDir, destName);
      fs.copyFileSync(srcPath, destPath);
      copiedVideos += 1;
      return {
        src: `../../media/${post.slug}/${destName}`,
        mime: VIDEO_MIME[ext] || 'video/mp4',
      };
    };

    const renderVideoHtml = (src, mime, captionText) => {
      const caption =
        captionText && !/^\d+(x\d+)?$/.test(captionText.trim())
          ? `<figcaption>${escapeHtml(captionText.trim())}</figcaption>`
          : '';
      return `\n\n<figure class="media-figure"><video autoplay loop muted playsinline controls preload="metadata"><source src="${src}" type="${mime}" /></video>${caption}</figure>\n\n`;
    };

    const transformed = transformOutsideCodeBlocks(post.content, (chunk) => {
      // 1. Obsidian media embeds: ![[image.png]] / ![[clip.mp4|Caption]]
      let out = chunk.replace(/!\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (full, target, meta) => {
        const ext = path.extname(target.trim()).toLowerCase();
        if (VIDEO_EXTS.has(ext)) {
          const resolved = resolveImage(target, post.noteDir, vaultImageIndex);
          if (!resolved) {
            console.warn(`  [warn] Video not found for "${post.stem}": ${target}`);
            return full;
          }
          const { src, mime } = copyVideo(resolved);
          return renderVideoHtml(src, mime, meta || '');
        }
        if (!IMAGE_EXTS.has(ext)) {
          return meta?.trim() || target.trim();
        }
        const resolved = resolveImage(target, post.noteDir, vaultImageIndex);
        if (!resolved) {
          console.warn(`  [warn] Image not found for "${post.stem}": ${target}`);
          return full;
        }
        const relUrl = copyAsset(resolved);
        const alt = meta && !/^\d+(x\d+)?$/.test(meta.trim()) ? meta.trim() : path.basename(target, ext);
        return `![${alt}](${relUrl})`;
      });

      // 2. Standard local Markdown media: ![alt](local-image.png) or ![caption](clip.mp4)
      out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (full, alt, rawUrl) => {
        const cleanUrl = rawUrl.trim().replace(/^<|>$/g, '');
        if (/^(https?:|data:|\/)/i.test(cleanUrl) || cleanUrl.startsWith('./_assets/')) {
          return full;
        }
        const ext = path.extname(cleanUrl.split('?')[0]).toLowerCase();
        if (VIDEO_EXTS.has(ext)) {
          const resolved = resolveImage(cleanUrl, post.noteDir, vaultImageIndex);
          if (!resolved) {
            console.warn(`  [warn] Video not found for "${post.stem}": ${cleanUrl}`);
            return full;
          }
          const { src, mime } = copyVideo(resolved);
          return renderVideoHtml(src, mime, alt || '');
        }
        if (!IMAGE_EXTS.has(ext)) return full;
        const resolved = resolveImage(cleanUrl, post.noteDir, vaultImageIndex);
        if (!resolved) {
          console.warn(`  [warn] Image not found for "${post.stem}": ${cleanUrl}`);
          return full;
        }
        const relUrl = copyAsset(resolved);
        return `![${alt}](${relUrl})`;
      });

      // 3. Obsidian wikilinks: [[Note]] or [[Note|Alias]]
      out = out.replace(/\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g, (_, target, heading, alias) => {
        const label = (alias || target).trim();
        const targetSlug = publishedMap.get(target.trim().toLowerCase());
        if (targetSlug) {
          const anchor = heading ? `#${slugify(heading)}` : '';
          return `[${label}](../${targetSlug}/${anchor})`;
        }
        return label;
      });

      return out;
    });

    // Pick social preview image (explicit frontmatter `image:` or first raster image in post)
    let ogImage = '';
    if (post.rawImage) {
      if (/^https?:\/\//i.test(post.rawImage)) {
        ogImage = post.rawImage;
      } else {
        const resolvedOg = resolveImage(post.rawImage, post.noteDir, vaultImageIndex);
        if (resolvedOg) {
          fs.mkdirSync(PUBLIC_OG_DIR, { recursive: true });
          const ext = path.extname(resolvedOg).toLowerCase();
          const destName = `${post.slug}${ext}`;
          fs.copyFileSync(resolvedOg, path.join(PUBLIC_OG_DIR, destName));
          ogImage = `og/${destName}`;
        }
      }
    } else if (firstRasterImageSrc) {
      fs.mkdirSync(PUBLIC_OG_DIR, { recursive: true });
      const ext = path.extname(firstRasterImageSrc).toLowerCase();
      const destName = `${post.slug}${ext}`;
      fs.copyFileSync(firstRasterImageSrc, path.join(PUBLIC_OG_DIR, destName));
      ogImage = `og/${destName}`;
    }

    const finalFrontmatter = {
      ...post.frontmatter,
      ...(ogImage ? { ogImage } : {}),
    };

    const output = matter.stringify(transformed.trimStart(), finalFrontmatter);
    fs.writeFileSync(path.join(CONTENT_DIR, `${post.slug}.md`), output, 'utf8');
  }

  console.log(
    `Synced ${syncedProfile ? 'profile + ' : ''}${posts.length} post(s), ${copiedImages} image(s), and ${copiedVideos} video(s) from ${BLOG_DIR}`
  );
}

main();
