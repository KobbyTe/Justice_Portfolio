// Live HTML for search engines, AI tools and link previews.
//
// The site is a React app, so its raw HTML is an empty shell. This Vercel
// function builds each public page on request from live Supabase data, so new
// posts, videos and edits show up within about a minute — no redeploy needed.
// It returns the normal app shell (dist/spa-shell.html, served at /spa-shell)
// with the page's own title, description, canonical, structured data and a
// readable text version inside #root, which React replaces on load.
//
// Routed here from vercel.json as /api/render?path=<original path>.
// Any failure falls back to the plain shell, so the site never breaks.

const SITE = "https://justiceansah.com";
// Public, read-only project URL and publishable key (also shipped in the site's JS bundle).
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || "https://gedyuhvplhezskysdacv.supabase.co";
const SUPABASE_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdlZHl1aHZwbGhlenNreXNkYWN2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYzMzg1MzMsImV4cCI6MjA3MTkxNDUzM30.wwjLMmkbFL3DrIOpPuO6L_rMzXHJE7yDo_r1qvxyOEE";

const NAME = "Justice Ansah";
const TAGLINE = "Ghanaian multidisciplinary creative technologist and innovation specialist";
const DEFAULT_DESC =
  "Justice Ansah is a Ghanaian creative technologist and innovation specialist helping individuals, businesses and institutions turn ideas into practical solutions: creative product design, technology and engineering, AI training and consulting, and STEM education.";
const DEFAULT_IMAGE = `${SITE}/og-cover.jpg`;

// ---------- helpers ----------
const esc = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const stripHtml = (html = "") =>
  String(html)
    .replace(/<(script|style|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();

const paragraphs = (text = "") =>
  stripHtml(text)
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p)}</p>`)
    .join("\n");

const truncate = (s = "", n = 158) => {
  const t = stripHtml(s).replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";
};

const isoDate = (d) => {
  const t = d ? new Date(d) : null;
  return t && !isNaN(t) ? t.toISOString().slice(0, 10) : undefined;
};

const isUrl = (u) => /^https?:\/\//.test(u || "");
const isVlog = (p) => !!(p && typeof p.featured_video_url === "string" && p.featured_video_url.trim());
const postPath = (p) => (isVlog(p) ? `/watch/${p.slug}` : `/blog/${p.slug}`);
const youTubeId = (u) =>
  (String(u || "").match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/) || [])[1];
const thumbFor = (p) =>
  isUrl(p.featured_image_url)
    ? p.featured_image_url
    : youTubeId(p.featured_video_url)
      ? `https://img.youtube.com/vi/${youTubeId(p.featured_video_url)}/hqdefault.jpg`
      : undefined;

// ---------- data ----------
async function q(path) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    return Array.isArray(j) ? j : [];
  } catch (e) {
    console.warn(`[render] ${path.split("?")[0]}: ${e.message}`);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

const PROJECT_FIELDS = "id,title,description,category,technologies,project_url,github_url,image_url,is_featured,created_at";
// Case-study details live in a JSON file in storage, keyed by project id
// (written by the admin dashboard; see src/lib/projectStore.ts).
const CASE_STUDIES_URL = `${SUPABASE_URL}/storage/v1/object/public/portfolio-assets/projects/case-studies.json`;
// Keep in step with src/data/projects.ts
const PROJECT_STATUS = {
  completed: "Completed",
  prototype: "Working prototype",
  in_development: "In development",
  concept: "Concept / research stage",
  collaborative: "Collaborative project",
};
const SLUG_RE = /^[a-z0-9-]+$/i;
const projectPath = (p) => `/projects/${p.slug}`;

const POST_FIELDS =
  "title,slug,excerpt,category,tags,published_at,updated_at,featured_image_url,featured_video_url";

async function loadData(needs) {
  const want = new Set(needs);
  const [about, projects, posts, certs, recs, impact, social, skills, gallery] = await Promise.all([
    want.has("about") ? q("about_content?select=description,hero_description,about_description,location&limit=1") : [],
    want.has("projects")
      ? loadProjects()
      : [],
    want.has("posts") ? q(`blog_posts?select=${POST_FIELDS}&is_published=eq.true&order=published_at.desc`) : [],
    want.has("certs") ? q("certificates?select=title,issuer,issued_on,description&is_active=eq.true&order=sort_order") : [],
    want.has("recs") ? q("recommendations?select=name,position,company,message&is_active=eq.true&order=sort_order") : [],
    want.has("impact") ? q("impact_metrics?select=*&limit=1") : [],
    q("social_links?select=platform,url&is_active=eq.true&order=sort_order"),
    want.has("skills") ? q("skills?select=name&is_active=eq.true&order=sort_order") : [],
    want.has("gallery") ? loadGallery() : [],
  ]);
  return {
    about: about[0] || null,
    projects,
    posts: posts.filter((p) => p.slug && /^[a-z0-9-]+$/i.test(p.slug)),
    certs,
    recs,
    impact: impact[0] || null,
    social: social.filter((s) => isUrl(s.url)),
    skills,
    gallery,
  };
}

const absUrl = (u) => (isUrl(u) ? u : u && u.startsWith("/") ? `${SITE}${u}` : undefined);

async function loadGallery() {
  const rows = await q(
    "gallery?select=title,description,category,image_url,webp_url,media_type,video_url,created_at&is_active=eq.true&order=sort_order"
  );
  return rows
    .map((g) => ({ ...g, src: absUrl(g.image_url) || absUrl(g.webp_url) }))
    .filter((g) => g.src);
}

// ---------- shared markup ----------
const NAV = [
  ["/", "Home"],
  ["/about", "About"],
  ["/services", "Services"],
  ["/resume", "Resume"],
  ["/projects", "Projects"],
  ["/blog", "Blog"],
  ["/gallery", "Gallery"],
  ["/certificates", "Certificates"],
  ["/booking", "Book a meeting"],
  ["/wall", "Community wall"],
];

// Minimal styling so the text version is readable for the moment before React loads.
const STYLE = `<style id="prerender-style">
#prerender{max-width:820px;margin:0 auto;padding:96px 20px 64px;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.65;color:#e5e7eb;background:#0b0f14}
#prerender a{color:#38bdf8}#prerender h1{font-size:2rem;line-height:1.2;margin:0 0 .5rem;color:#fff}
#prerender h2{font-size:1.25rem;margin:2rem 0 .5rem;color:#fff}#prerender nav{display:flex;flex-wrap:wrap;gap:.75rem 1.25rem;margin-bottom:2rem;font-size:.95rem}
#prerender ul{padding-left:1.2rem}#prerender .lead{font-size:1.1rem;color:#cbd5e1}
</style>`;

const shellBody = (inner, data) => {
  const links = data.social.length
    ? `<p>Find Justice online: ${data.social
        .map((s) => `<a href="${esc(s.url)}" rel="me">${esc(s.platform)}</a>`)
        .join(" · ")}</p>`
    : "";
  return `<div id="prerender">
<nav aria-label="Main">${NAV.map(([h, t]) => `<a href="${h}">${t}</a>`).join("")}</nav>
<main>
${inner}
</main>
<footer><p>${esc(NAME)} — ${esc(TAGLINE)}, based in Accra, Ghana. Contact: <a href="mailto:kwabsstudios@gmail.com">kwabsstudios@gmail.com</a> · WhatsApp <a href="https://wa.me/233599984880">+233 59 998 4880</a> · <a href="/booking">Book a consultation</a></p>${links}</footer>
</div>`;
};

const intro = (data) => {
  const loc = data.about?.location ? `${data.about.location}, Ghana` : "Accra, Ghana";
  return `<p class="lead">${esc(NAME)} is a ${esc(TAGLINE)} based in ${esc(loc)}. He helps individuals, startups, businesses and schools turn ideas into practical solutions through creative product development, robotics, IoT and software, AI training and consulting, and STEM education, and teaches robotics as a STEM instructor at InovTech STEM Center.</p>`;
};

const impactList = (m) =>
  m
    ? `<h2>Impact</h2><ul>
<li>${esc(m.students_impacted)}+ students impacted</li>
<li>${esc(m.teachers_trained)}+ teachers trained</li>
<li>${esc(m.girls_mentored)}+ girls mentored</li>
<li>${esc(m.schools_taught)}+ schools taught</li>
</ul>`
    : "";

const projectList = (projects, full = false) =>
  projects.length
    ? `<ul>${projects
        .map((p) => {
          const tech = (p.technologies || []).join(", ");
          const desc = full ? stripHtml(p.description || "") : truncate(p.description || "", 200);
          const status = PROJECT_STATUS[p.status] || "";
          return `<li><a href="${projectPath(p)}"><strong>${esc(p.title)}</strong></a>${p.category ? ` (${esc(p.category)}${status ? `, ${esc(status)}` : ""})` : ""}: ${esc(desc)}${tech ? ` Built with ${esc(tech)}.` : ""}</li>`;
        })
        .join("\n")}</ul>`
    : "";

const postList = (posts, limit) =>
  posts.length
    ? `<ul>${posts
        .slice(0, limit || posts.length)
        .map(
          (p) =>
            `<li><a href="${postPath(p)}">${esc(p.title)}</a>${isVlog(p) ? " (video)" : ""}${p.published_at ? ` <small>(${isoDate(p.published_at)})</small>` : ""}${p.excerpt ? ` — ${esc(truncate(p.excerpt, 160))}` : ""}</li>`
        )
        .join("\n")}</ul>`
    : "";

const skillList = (skills) =>
  skills.length ? `<h2>Skills</h2><ul>${skills.map((s) => `<li>${esc(s.name)}</li>`).join("")}</ul>` : "";


// ---------- services (keep in step with src/data/services.ts) ----------
const SERVICES = [
  ["Creative Innovation & Product Development", "From a rough idea to a designed, modelled and printed product.", ["Creative concept development", "Product innovation", "Product design and development", "3D modelling and design", "3D printing and prototyping", "Digital creative design", "Personalised products and keepsakes", "Creative problem-solving"]],
  ["Technology & Engineering Solutions", "Electronics, embedded systems, robotics and software that work in the real world.", ["Electronics development", "PCB design using KiCad", "ESP32 and Arduino programming", "Embedded systems development", "IoT development", "Robotics and automation", "CAD and mechanical modelling", "Software and web application development", "Technical troubleshooting and prototyping"]],
  ["AI Training & Business Consulting", "Practical AI skills for individuals, and AI workflows for teams and businesses.", ["Individual AI tuition: ChatGPT and Gemini, prompt engineering, AI-assisted research, writing, content creation and learning", "Business AI training: office productivity, marketing, customer communication, research, reporting and responsible AI", "Business AI consulting: workflow assessment, AI tool recommendations, workflow design and implementation, staff training"]],
  ["STEM & Technology Education", "Hands-on robotics, electronics and coding education for schools, teachers and learners.", ["Robotics education", "Arduino and electronics training", "Programming lessons", "AI literacy", "STEM workshops", "School robotics programmes", "Teacher technology training", "Educational resource development"]],
];

const servicesList = (full) =>
  `<h2>Services</h2><ul>${SERVICES.map(
    ([t, s, items]) => `<li><strong>${esc(t)}</strong>: ${esc(s)}${full ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : ""}</li>`
  ).join("\n")}</ul>${full ? "" : `<p><a href="/services">All services</a></p>`}`;

// ---------- pages ----------
const personRef = { "@id": `${SITE}/#person` };

const STATIC_PAGES = {
  "/": {
    needs: ["about", "projects", "posts", "recs", "impact"],
    build: (d) => ({
      title: "Justice Ansah | Creative Technologist & Innovation Specialist",
      description: DEFAULT_DESC,
      body: `<h1>${esc(NAME)} — Ideas. Creativity. Technology. Innovation.</h1>
<p><strong>Creative Thinking. Intelligent Technology. Practical Innovation.</strong></p>
${servicesList(false)}
${intro(d)}
${impactList(d.impact)}
${d.projects.length ? `<h2>Selected projects</h2>${projectList(d.projects.slice(0, 6))}<p><a href="/projects">All projects</a></p>` : ""}
${d.posts.length ? `<h2>Latest posts and videos</h2>${postList(d.posts, 6)}<p><a href="/blog">All posts</a></p>` : ""}
${d.recs.length ? `<h2>What people say</h2><ul>${d.recs.map((r) => `<li>${esc(r.name)}${r.position ? `, ${esc(r.position)}` : ""}${r.company ? ` at ${esc(r.company)}` : ""}: “${esc(truncate(r.message, 300))}”</li>`).join("\n")}</ul>` : ""}`,
    }),
  },
  "/about": {
    needs: ["about", "skills", "impact"],
    build: (d) => ({
      title: "About Justice Ansah | Creative Technologist & Innovation Specialist",
      description:
        "About Justice Ansah, a Ghanaian creative technologist and innovation specialist: AI trainer and consultant, robotics and IoT engineer, and STEM instructor at InovTech STEM Center in Accra.",
      jsonLd: { "@context": "https://schema.org", "@type": "ProfilePage", mainEntity: personRef, url: `${SITE}/about` },
      body: `<h1>About ${esc(NAME)}</h1>
${intro(d)}
${d.about?.about_description ? paragraphs(d.about.about_description) : d.about?.description ? paragraphs(d.about.description) : ""}
${skillList(d.skills)}
${impactList(d.impact)}`,
    }),
  },
  "/services": {
    needs: [],
    build: () => ({
      title: "Services | Justice Ansah — Creative, Technology, AI & STEM",
      description:
        "Creative product development, technology and engineering, AI training and consulting, and STEM education services by Justice Ansah, for clients in Ghana and worldwide.",
      body: `<h1>Services by ${esc(NAME)}</h1>
<p class="lead">I help individuals, startups, businesses and educational institutions transform ideas into practical solutions through creative innovation, technology, artificial intelligence and education.</p>
${servicesList(true)}
<p><a href="/booking">Book a consultation</a>. Prices are quoted per project, in GHS or USD.</p>`,
    }),
  },
  "/projects": {
    needs: ["projects"],
    build: (d) => ({
      title: "Portfolio & Case Studies | Justice Ansah",
      description:
        "Projects and case studies by Justice Ansah: product innovation, electronics and PCB design, robotics, IoT, software, AI, CAD and 3D printing, and STEM education in Ghana.",
      body: `<h1>Projects and case studies by ${esc(NAME)}</h1>
<p class="lead">Products, prototypes and solutions across creative design, engineering, software, AI and STEM education. Each project page covers the problem, the process and the results.</p>
${projectList(d.projects, true)}`,
    }),
  },
  "/blog": {
    needs: ["posts"],
    build: (d) => ({
      title: "Blog & Vlogs | Justice Ansah",
      description:
        "Articles and vlogs by Justice Ansah on creative technology, innovation, AI, robotics, IoT and STEM education in Ghana.",
      body: `<h1>Blog &amp; vlogs by ${esc(NAME)}</h1>
<p class="lead">Writing and videos on creative technology, innovation, AI, robotics and STEM education in Ghana.</p>
${postList(d.posts)}`,
    }),
  },
  "/resume": {
    needs: ["skills"],
    build: (d) => ({
      title: "Resume | Justice Ansah — Creative Technologist & Innovation Specialist",
      description:
        "Resume of Justice Ansah, creative technologist and innovation specialist: STEM instructor and junior robotics engineer at InovTech STEM Center, Technovation mentor, and former intern at Academic City University.",
      body: `<h1>Resume — ${esc(NAME)}</h1>
${intro(d)}
<h2>Experience</h2>
<ul>
<li>2025 – present: STEM Instructor &amp; Junior Robotics Engineer, InovTech STEM Center — robotics workshops with LEGO Mindstorms, Arduino and Avishkaar.</li>
<li>2025: Girls' mentor, Technovation — guiding girls to solve global problems with technology.</li>
<li>2024: Intern, Academic City University — helped build a plastic shredder and a 3D-printer filament extruder.</li>
</ul>
<h2>Education</h2>
<ul><li>2023: General Science (ICT), Aggrey Memorial A.M.E. Zion Senior High School</li></ul>
${skillList(d.skills)}`,
    }),
  },
  "/certificates": {
    needs: ["certs"],
    build: (d) => ({
      title: "Certificates & Awards | Justice Ansah",
      description: "Certificates, awards and recognitions earned by Justice Ansah in AI, robotics, STEM education and innovation.",
      body: `<h1>Certificates &amp; awards — ${esc(NAME)}</h1>
${d.certs.length ? `<ul>${d.certs.map((c) => `<li><strong>${esc(c.title)}</strong>${c.issuer ? ` — ${esc(c.issuer)}` : ""}${c.issued_on ? ` (${isoDate(c.issued_on)})` : ""}${c.description ? `: ${esc(truncate(c.description, 200))}` : ""}</li>`).join("\n")}</ul>` : ""}`,
    }),
  },
  "/gallery": {
    needs: ["gallery"],
    build: (d) => {
      const items = d.gallery || [];
      const caption = (g) => [g.title, g.description].filter(Boolean).map((t) => stripHtml(t)).join(" — ");
      const cats = [...new Set(items.map((g) => g.category).filter(Boolean))];
      return {
        title: "Gallery | Justice Ansah — Projects, Workshops & STEM Outreach in Ghana",
        description: `Photos${items.length ? ` (${items.length})` : ""} of Justice Ansah's projects, workshops, STEM outreach and innovation work in Ghana.`,
        image: items[0]?.src,
        jsonLd: items.length
          ? {
              "@context": "https://schema.org",
              "@type": "ImageGallery",
              name: "Justice Ansah — Gallery",
              url: `${SITE}/gallery`,
              author: personRef,
              image: items.slice(0, 100).map((g) => ({
                "@type": "ImageObject",
                contentUrl: g.src,
                name: g.title ? stripHtml(g.title) : `Justice Ansah — ${g.category || "STEM outreach"}`,
                description: caption(g) || undefined,
                creator: personRef,
                creditText: NAME,
                copyrightNotice: NAME,
                uploadDate: g.created_at || undefined,
              })),
            }
          : undefined,
        // Text and links only (no <img>), so visitors don't download every photo
        // before the real gallery loads; search engines get the images via
        // structured data and the image sitemap.
        body: `<h1>Gallery — ${esc(NAME)}</h1>
<p class="lead">Photos from projects, workshops, STEM outreach and innovation work across Ghana${cats.length ? `, including ${esc(cats.join(", "))}` : ""}.</p>
${items.length ? `<ul>${items.map((g) => `<li><a href="${esc(g.src)}">${esc(g.title ? stripHtml(g.title) : "Photo")}</a>${g.category ? ` (${esc(g.category)})` : ""}${g.description ? `: ${esc(truncate(g.description, 200))}` : ""}</li>`).join("\n")}</ul>` : ""}`,
      };
    },
  },
  "/booking": {
    needs: [],
    build: () => ({
      title: "Book a Service | Justice Ansah",
      description: "Book a consultation with Justice Ansah: creative product design, technology and engineering, AI training and consulting, or STEM education. Choose a time online.",
      body: `<h1>Book a service with ${esc(NAME)}</h1><p class="lead">Choose a service, tell me about your project and pick a time: creative product design, technology and engineering, AI training and consulting, or STEM education. Times are shown in Ghana time (GMT).</p>`,
    }),
  },
  "/wall": {
    needs: [],
    build: () => ({
      title: "Community Wall | Justice Ansah",
      description: "Leave a message for Justice Ansah on his community wall.",
      body: `<h1>Community wall</h1><p class="lead">Messages from students, colleagues and friends of ${esc(NAME)}.</p>`,
    }),
  },
};

async function loadPost(slug) {
  if (!/^[a-z0-9-]+$/i.test(slug)) return null;
  const rows = await q(
    `blog_posts?select=${POST_FIELDS},content&is_published=eq.true&slug=eq.${encodeURIComponent(slug)}&limit=1`
  );
  return rows[0] || null;
}

function postPage(p) {
  const vlog = isVlog(p);
  const desc = truncate(p.excerpt || p.content || "", 158) || `${vlog ? "A video" : "A post"} by ${NAME}.`;
  const image = thumbFor(p);
  const url = `${SITE}${postPath(p)}`;
  const ytId = youTubeId(p.featured_video_url);
  const jsonLd = vlog
    ? {
        "@context": "https://schema.org",
        "@type": "VideoObject",
        name: p.title,
        description: desc,
        thumbnailUrl: [image || DEFAULT_IMAGE],
        uploadDate: p.published_at || undefined,
        ...(ytId
          ? { embedUrl: `https://www.youtube.com/embed/${ytId}` }
          : isUrl(p.featured_video_url)
            ? { contentUrl: p.featured_video_url }
            : {}),
        author: personRef,
        publisher: personRef,
        url,
        keywords: (p.tags || []).join(", ") || undefined,
      }
    : {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: p.title,
        description: desc,
        image: image || undefined,
        datePublished: p.published_at || undefined,
        dateModified: p.updated_at || p.published_at || undefined,
        author: personRef,
        mainEntityOfPage: url,
        keywords: (p.tags || []).join(", ") || undefined,
      };
  return {
    title: `${p.title} | Justice Ansah`,
    description: desc,
    type: vlog ? "video.other" : "article",
    image,
    video: vlog && isUrl(p.featured_video_url) && !ytId ? p.featured_video_url : undefined,
    jsonLd,
    body: `<article>
<h1>${esc(p.title)}</h1>
<p><small>${vlog ? "Video" : "Post"} by <a href="/about">${esc(NAME)}</a>${p.published_at ? ` · ${isoDate(p.published_at)}` : ""}${p.category ? ` · ${esc(p.category)}` : ""}</small></p>
${vlog && p.excerpt ? `<p>${esc(stripHtml(p.excerpt))}</p>` : ""}
${!vlog && p.content ? paragraphs(p.content) : !vlog && p.excerpt ? `<p>${esc(p.excerpt)}</p>` : ""}
${vlog && p.content ? paragraphs(p.content) : ""}
</article>
<p><a href="/blog">More posts and videos</a></p>`,
  };
}

async function loadExtras() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(`${CASE_STUDIES_URL}?v=${Math.floor(Date.now() / 60000)}`, { signal: ctrl.signal });
    if (!r.ok) return {};
    const j = await r.json();
    return j && typeof j === "object" && !Array.isArray(j) ? j : {};
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}

// Keep in step with src/data/projects.ts (slugify, displayCategory) and src/lib/projectStore.ts (mergeProjects).
const slugify = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
const displayCategory = (c) =>
  c === "Web app" || c === "Mobile app" ? "Software Development" : c === "AI" ? "AI Projects" : c || "Projects";

async function loadProjects() {
  const [rows, extras] = await Promise.all([q(`projects?select=${PROJECT_FIELDS}&order=created_at.desc`), loadExtras()]);
  const taken = new Set();
  return rows
    .map((r) => {
      const x = extras[r.id] || {};
      let slug = slugify(x.slug || r.title) || r.id;
      if (taken.has(slug)) slug = `${slug}-${String(r.id).slice(0, 6)}`;
      taken.add(slug);
      return {
        ...x,
        ...r,
        slug,
        category: x.category || displayCategory(r.category),
        status: x.status || "completed",
        sort_order: Number(x.sort_order) || 0,
        gallery_urls: Array.isArray(x.gallery_urls) ? x.gallery_urls : [],
      };
    })
    .sort(
      (a, b) =>
        Number(!!b.is_featured) - Number(!!a.is_featured) ||
        a.sort_order - b.sort_order ||
        String(b.created_at || "").localeCompare(String(a.created_at || ""))
    );
}

async function loadProject(slug) {
  if (!SLUG_RE.test(slug)) return null;
  const all = await loadProjects();
  return all.find((p) => p.slug === slug) || all.find((p) => p.id === slug) || null;
}

const PROJECT_SECTIONS = [
  ["problem", "The problem"],
  ["solution", "The solution"],
  ["objectives", "Objectives"],
  ["process", "Design and development process"],
  ["contribution", "My contribution"],
  ["results", "Results and achievements"],
  ["challenges", "Challenges and lessons learned"],
];

function projectPage(p) {
  const url = `${SITE}${projectPath(p)}`;
  const desc = truncate(p.description || p.problem || "", 158) || `${p.title}, a ${p.category} project by ${NAME}.`;
  const image = absUrl(p.image_url) || (youTubeId(p.video_url) ? `https://img.youtube.com/vi/${youTubeId(p.video_url)}/hqdefault.jpg` : undefined);
  const status = PROJECT_STATUS[p.status] || PROJECT_STATUS.completed;
  const tech = (p.technologies || []).filter(Boolean);
  const gallery = (p.gallery_urls || []).map(absUrl).filter(Boolean);
  const sections = PROJECT_SECTIONS.filter(([k]) => (p[k] || "").trim())
    .map(([k, h]) => `<h2>${h}</h2>\n${paragraphs(p[k])}`)
    .join("\n");
  return {
    title: `${p.title} | Justice Ansah`,
    description: desc,
    type: "article",
    image,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      name: p.title,
      description: desc,
      image: [image, ...gallery].filter(Boolean),
      genre: p.category || undefined,
      keywords: tech.join(", ") || undefined,
      creativeWorkStatus: status,
      dateCreated: p.created_at || undefined,
      creator: personRef,
      url,
      ...(isUrl(p.video_url) ? { video: { "@type": "VideoObject", name: `${p.title} demonstration`, ...(youTubeId(p.video_url) ? { embedUrl: `https://www.youtube.com/embed/${youTubeId(p.video_url)}` } : { contentUrl: p.video_url }), thumbnailUrl: image || DEFAULT_IMAGE, description: desc } } : {}),
    },
    body: `<article>
<p><a href="/projects">Portfolio</a> › ${esc(p.category || "Project")}</p>
<h1>${esc(p.title)}</h1>
<p><small>${esc(p.category || "")} · Status: ${esc(status)}${p.collaborators ? ` · ${esc(p.collaborators)}` : ""}</small></p>
${p.description ? `<p class="lead">${esc(stripHtml(p.description))}</p>` : ""}
${sections}
${tech.length ? `<h2>Technologies and tools</h2><ul>${tech.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
${gallery.length ? `<h2>Images</h2>${gallery.map((g, i) => `<img src="${esc(g)}" alt="${esc(p.title)}, image ${i + 1}" loading="lazy" width="320">`).join("")}` : ""}
${isUrl(p.project_url) ? `<p><a href="${esc(p.project_url)}">View the project</a></p>` : ""}
${isUrl(p.github_url) ? `<p><a href="${esc(p.github_url)}">Source code</a></p>` : ""}
</article>
<p><a href="/projects">All projects</a> · <a href="/booking">Book a consultation</a></p>`,
  };
}

// ---------- shell ----------
let shellCache = null;
async function getShell(host) {
  if (shellCache) return shellCache;
  const hosts = [...new Set([host, "justiceansah.com"].filter(Boolean))];
  for (const h of hosts) {
    try {
      const r = await fetch(`https://${h}/spa-shell`, { headers: { "x-render-internal": "1" } });
      if (r.ok) {
        const t = await r.text();
        if (t.includes('<div id="root">')) {
          shellCache = t;
          return t;
        }
      }
    } catch {
      /* try next */
    }
  }
  throw new Error("could not load app shell");
}

function setTag(html, re, replacement) {
  return re.test(html) ? html.replace(re, () => replacement) : html.replace("</head>", () => `    ${replacement}\n  </head>`);
}

function renderHtml(shell, path, page, data) {
  const url = `${SITE}${path}`;
  let html = shell;
  html = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(page.title)}</title>`);
  html = setTag(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${esc(page.description)}" />`);
  html = setTag(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}" />`);
  html = setTag(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(page.title)}" />`);
  html = setTag(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(page.description)}" />`);
  html = setTag(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${url}" />`);
  html = setTag(html, /<meta property="og:type"[^>]*>/, `<meta property="og:type" content="${page.type || "website"}" />`);
  html = setTag(html, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(page.title)}" />`);
  html = setTag(html, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(page.description)}" />`);
  // Pages with their own picture (projects, posts, gallery) swap it in and drop the
  // default card's size/type/alt; everything else keeps the branded 1200×630 card.
  if (page.image && page.image !== DEFAULT_IMAGE) {
    html = setTag(html, /<meta property="og:image" [^>]*>/, `<meta property="og:image" content="${esc(page.image)}" />`);
    html = setTag(html, /<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${esc(page.image)}" />`);
    html = html.replace(/\s*<meta property="og:image:(width|height|alt|type|secure_url)"[^>]*>/g, "");
    html = html.replace(/\s*<meta name="twitter:image:alt"[^>]*>/g, "");
  }
  let extra = STYLE;
  if (page.video) extra += `\n    <meta property="og:video" content="${esc(page.video)}" />\n    <meta property="og:video:type" content="video/mp4" />`;
  if (page.noindex) extra += `\n    <meta name="robots" content="noindex" />`;
  if (page.jsonLd) {
    extra += `\n    <script type="application/ld+json">${JSON.stringify(page.jsonLd).replace(/</g, "\\u003c")}</script>`;
  }
  html = html.replace("</head>", () => `    ${extra}\n  </head>`);
  html = html.replace(/<div id="root">\s*<\/div>/, () => `<div id="root">${shellBody(page.body, data)}</div>`);
  return html;
}

// ---------- sitemap / llms.txt ----------
async function sitemap() {
  const posts = (await q(`blog_posts?select=slug,published_at,updated_at,featured_video_url&is_published=eq.true&order=published_at.desc`)).filter(
    (p) => p.slug && /^[a-z0-9-]+$/i.test(p.slug)
  );
  const gallery = await loadGallery();
  const projects = await loadProjects();
  const projectImages = new Map(projects.map((p) => [projectPath(p), [p.image_url, ...(p.gallery_urls || [])].map(absUrl).filter(Boolean)]));
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    ...Object.keys(STATIC_PAGES).map((r) => [r, today, r === "/" ? "1.0" : "0.8"]),
    ...projects.map((p) => [projectPath(p), isoDate(p.created_at) || today, "0.7"]),
    ...posts.map((p) => [postPath(p), isoDate(p.updated_at || p.published_at) || today, "0.6"]),
  ]
    .map(([r, d, pri]) => {
      const list = r === "/gallery" ? gallery.slice(0, 1000).map((g) => g.src) : projectImages.get(r) || [];
      const imgs = list.map((src) => `<image:image><image:loc>${esc(src)}</image:loc></image:image>`).join("");
      return `  <url><loc>${SITE}${r}</loc><lastmod>${d}</lastmod><priority>${pri}</priority>${imgs}</url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`;
}

async function llmsTxt() {
  const d = await loadData(["projects", "posts"]);
  const pages = Object.entries(STATIC_PAGES).map(([r, def]) => [r, def.build({ ...d, about: null, impact: null, recs: [], certs: [], skills: [], gallery: [] })]);
  const lines = [
    `# ${NAME}`,
    "",
    `> ${DEFAULT_DESC}`,
    "",
    `${NAME} (justiceansah.com) is a ${TAGLINE} based in Accra, Ghana. He helps individuals, businesses and institutions turn ideas into practical solutions through four services: creative product design and development, technology and engineering (robotics, IoT, electronics and software), AI training and consulting, and STEM education. He is also a STEM instructor and junior robotics engineer at InovTech STEM Center and a Technovation mentor. Clients can book a consultation at ${SITE}/booking.`,
    "",
    "## Pages",
    ...pages.map(([r, p]) => `- [${p.title}](${SITE}${r}): ${p.description}`),
  ];
  if (d.projects.length) lines.push("", "## Projects", ...d.projects.map((p) => `- [${p.title}](${SITE}${projectPath(p)}): ${truncate(p.description || "", 200)}`));
  const articles = d.posts.filter((p) => !isVlog(p));
  const videos = d.posts.filter(isVlog);
  if (articles.length) lines.push("", "## Articles", ...articles.map((p) => `- [${p.title}](${SITE}${postPath(p)})`));
  if (videos.length) lines.push("", "## Videos", ...videos.map((p) => `- [${p.title}](${SITE}${postPath(p)})`));
  lines.push("", "## Contact", "- Email: kwabsstudios@gmail.com", "- WhatsApp: +233 59 998 4880", `- Book a consultation: ${SITE}/booking`, ...d.social.map((s) => `- ${s.platform.trim()}: ${s.url}`));
  return lines.join("\n") + "\n";
}

// ---------- handler ----------
const CACHE = "public, max-age=0, s-maxage=60, stale-while-revalidate=86400";

export default async function handler(req, res) {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  let path = "/";
  try {
    path = new URL(req.url, "https://x").searchParams.get("path") || "/";
  } catch {
    /* default */
  }
  path = ("/" + path.replace(/^\/+/, "")).replace(/\/+$/, "") || "/";

  try {
    if (path === "/sitemap.xml") {
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", CACHE);
      return res.status(200).send(await sitemap());
    }
    if (path === "/llms.txt") {
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Cache-Control", CACHE);
      return res.status(200).send(await llmsTxt());
    }

    const shell = await getShell(host);
    let page;
    let data;
    let status = 200;

    const m = path.match(/^\/(blog|watch)\/([^/]+)$/);
    const pm = path.match(/^\/projects\/([^/]+)$/);
    if (pm) {
      const project = await loadProject(pm[1]);
      data = await loadData([]);
      if (project) {
        page = projectPage(project);
      } else {
        status = 404;
        page = {
          title: "Not found | Justice Ansah",
          description: DEFAULT_DESC,
          noindex: true,
          body: `<h1>Project not found</h1><p><a href="/projects">See all projects</a></p>`,
        };
      }
    } else if (m) {
      const post = await loadPost(m[2]);
      if (post) {
        const canonical = postPath(post);
        if (canonical !== path) {
          // e.g. /blog/<video> -> /watch/<video>, /watch/<article> -> /blog/<article>
          res.setHeader("Cache-Control", CACHE);
          res.setHeader("Location", canonical);
          return res.status(301).end();
        }
        data = await loadData([]);
        page = postPage(post);
      } else {
        data = await loadData([]);
        status = 404;
        page = {
          title: "Not found | Justice Ansah",
          description: DEFAULT_DESC,
          noindex: true,
          body: `<h1>Page not found</h1><p><a href="/blog">See all posts and videos</a></p>`,
        };
      }
    } else if (STATIC_PAGES[path]) {
      const def = STATIC_PAGES[path];
      data = await loadData(def.needs);
      page = def.build(data);
    } else {
      // Unknown route: plain app shell, let React handle it.
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", CACHE);
      return res.status(200).send(shell);
    }

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", status === 200 ? CACHE : "public, max-age=0, s-maxage=30");
    return res.status(status).send(renderHtml(shell, path, page, data));
  } catch (e) {
    console.error("[render] failed:", e);
    // Last resort: send the visitor to the static app shell so the site keeps working.
    try {
      const shell = await getShell(host);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).send(shell);
    } catch {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Location", "/spa-shell");
      return res.status(302).end();
    }
  }
}
