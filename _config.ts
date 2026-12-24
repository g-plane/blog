import lume from '@lumeland/lume'
import date from '@lumeland/plugin-date'
import feed from '@lumeland/plugin-feed'
import googleFonts from '@lumeland/plugin-google-fonts'
import imageSize from '@lumeland/plugin-image-size'
import inline from '@lumeland/plugin-inline'
import lightningcss from '@lumeland/plugin-lightningcss'
import markdownFootnotes from '@lumeland/plugin-markdown-footnotes'
import minifyHtml from '@lumeland/plugin-minify-html'
import resolveUrls from '@lumeland/plugin-resolve-urls'
import shiki from '@shikijs/markdown-it'

const site = lume(
  {
    src: './src',
    prettyUrls: false,
    server: {
      debugBar: false,
    },
  },
  {
    markdown: {
      plugins: [await shiki({ theme: 'ayu-light' })],
    },
  },
)

site
  .use(googleFonts({
    cssFile: '_assets/fonts.css',
    subsets: ['latin', 'latin-ext'],
    fonts: {
      'Fira Sans': 'https://fonts.googleapis.com/css2?family=Fira+Sans:ital@0;1&display=swap',
      'Fira Code': 'https://fonts.googleapis.com/css2?family=Fira+Code',
    },
  }))
  .use(markdownFootnotes())
  .use(feed({ output: '/rss.xml' }))
  .use(date())
  .use(imageSize())
  .use(lightningcss())
  .use(resolveUrls())
  .use(inline())
  .use(minifyHtml())

site
  .add('_assets')
  .add('images')

site
  .data('lang', 'zh-CN')
  .data('description', 'The personal blog of Pig Fang.')
  .data('keywords', 'Pig Fang, GPlane, g-plane')
  .data('layout', 'post.vto', '/posts')
  .data('layout', 'post.vto', '/about')

site.process(['.html'], (pages) => {
  pages.forEach(({ document }) => {
    document.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((heading) => {
      const slug = heading.textContent.replaceAll(' ', '-')
      heading.id = slug
      const link = document.createElement('a')
      link.setAttribute('class', 'header-anchor')
      link.setAttribute('href', `#${slug}`)
      link.textContent = '¶'
      heading.prepend(link)
    })
  })
})

export default site
