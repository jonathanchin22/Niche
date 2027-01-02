// Google Fonts for CI builds, without Google: next/font reads its CSS from here
// (NEXT_FONT_GOOGLE_MOCKED_RESPONSES), so a slow or changed response can't fail a
// build. Pages fall back to system fonts; Vercel's builds fetch the real ones.
module.exports = new Proxy({}, {
  get(_, url) {
    if (typeof url !== "string" || !url.startsWith("https://fonts.googleapis.com/")) return undefined
    const family = new URL(url).searchParams.get("family").split(":")[0]
    return `/* latin */
@font-face {
  font-family: '${family}';
  font-style: normal;
  font-weight: 400;
  src: url(https://fonts.gstatic.com/s/standin/standin.woff2) format('woff2');
  unicode-range: U+0000-00FF;
}`
  },
})
