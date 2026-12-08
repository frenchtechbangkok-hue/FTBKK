// Stand-in for postcss inside sanitize-html (astro.config.mjs, noPostcssInSanitizer). sanitize-html
// only calls postcss to filter style="" attributes, which renderMarkdown never allows
// (parseStyleAttributes: false), and the real package plus its source maps weigh ~185 KB that
// every cold Worker had to load before showing a post.
export function parse() {
  throw new Error('style attributes are not allowed');
}
export default { parse };
