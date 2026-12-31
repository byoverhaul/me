const PROJECTS: {
  name: string
  description: string
  previewImage: string
  repoUrl: string
  liveLink: string
  featured?: boolean
  tags?: string[]
}[] = [
  {
    name: 'Typefn',
    featured: true,
    tags: ['TanStack Start', 'Go', 'PostgreSQL', 'Tree-sitter'],
    description:
      'A typing trainer for software engineers that uses real functions from open-source repositories. Tree-sitter extracts code across TypeScript, JavaScript, Go, PHP, and Python. The trainer preserves auto-indent, marks errors without forcing a correction, and turns timed runs into history, leaderboards, and weak-symbol drills.',
    liveLink: 'https://www.typefn.dev/',
    previewImage: 'typefn/1.png',
    repoUrl: '#',
  },
  {
    name: 'Sportsmans Warehouse',
    featured: true,
    tags: ['Vue', 'Node.js', 'Tailwind', 'Payment Gateway'],
    description:
      'The online store for Sportsman’s Warehouse, a South African sporting goods retailer. I owned the Template Builder module end to end for the redesign. Shoppers search products, choose a local store, pay online, and track orders.',
    liveLink: 'https://www.sportsmanswarehouse.co.za/',
    previewImage: 'sportsmans-warehouse/1.png',
    repoUrl: '#',
  },
  {
    name: 'Outdoor Warehouse',
    featured: false,
    tags: ['Vue', 'Node.js', 'Tailwind', 'E-commerce'],
    description:
      'The online store for Outdoor Warehouse, a South African camping and outdoor retailer. I work across the stack with Vue, Node.js, and Tailwind. Customers shop by product or activity, read buying advice, find a store, and track orders.',
    liveLink: 'https://www.outdoorwarehouse.co.za/',
    previewImage: 'outdoor-warehouse/1.png',
    repoUrl: '#',
  },
  {
    name: 'Shelflife',
    featured: false,
    tags: ['Vue', 'Node.js', 'Streetwear', 'E-commerce'],
    description:
      'A streetwear and sneaker storefront for a South African lifestyle retailer. Shoppers browse new releases, explore collections, and check out through an e-commerce experience built for product launches and everyday shopping.',
    liveLink: 'https://www.shelflife.co.za/',
    previewImage: 'shelflife/1.png',
    repoUrl: '#',
  },
  {
    name: 'Museum Macan',
    featured: true,
    tags: ['Vue', 'Node.js', 'Ticketing', 'Cultural'],
    description:
      'The website for Museum MACAN, a museum of modern and contemporary art in Indonesia. Visitors explore exhibitions and programs, book tickets, and plan visits through a content-rich experience.',
    liveLink: 'https://www.museummacan.org/',
    previewImage: 'museum-macan/1.png',
    repoUrl: '#',
  },
  {
    name: 'Woermann Fresh',
    featured: false,
    tags: ['Vue', 'Node.js', 'E-commerce', 'Grocery'],
    description:
      'An online grocery platform for Woermann Fresh supermarkets in Namibia. Customers browse produce, butchery, bakery, and household essentials, place same-day delivery orders, and track purchases from store to doorstep.',
    liveLink: 'https://shop.woermannfresh.com/',
    previewImage: 'woermann-fresh/1.png',
    repoUrl: '#',
  },
  {
    name: 'Hey Halfway',
    featured: true,
    tags: ['Vue', 'Node.js', 'Automotive', 'Search'],
    description:
      'A used-car marketplace for the Halfway Group in South Africa. Drivers search, save, and compare vehicles across 22 dealerships, calculate finance instalments, and contact sales teams in one place.',
    liveLink: 'https://www.heyhalfway.com/',
    previewImage: 'hey-halfway/1.png',
    repoUrl: '#',
  },
  {
    name: 'Comprimage',
    featured: true,
    tags: ['Astro', 'TypeScript', 'WebAssembly', 'PWA'],
    description:
      'A browser-based image toolkit. Resize, compress, and convert images with MozJPEG, WebP, AVIF, and JPEG XL. Files stay on the device with no uploads or server processing. Progressive resizing and auto-quality tuning keep output smaller while preserving visual quality.',
    liveLink: 'https://comprimage.my.id/',
    previewImage: 'comprimage/1.png',
    repoUrl: '#',
  },
  {
    name: 'aibar',
    featured: true,
    tags: ['Go', 'Waybar', 'Clean Architecture', 'CLI'],
    description:
      'A Waybar usage monitor for AI coding tools. It watches local Codex sessions and polls Claude\'s OAuth usage endpoint, surfacing every provider and usage window as a compact tray icon with usage bars, percentages, and reset countdowns. Built in Go on a domain-first Clean Architecture where the core depends only on the standard library and every external source lives behind a port.',
    liveLink: '',
    previewImage: 'aibar/1.png',
    repoUrl: 'https://github.com/byoverhaul/aibar',
  },
  {
    name: 'AutoWealth',
    tags: ['PHP', 'Bootstrap', 'CSS'],
    description:
      'A robo-advisor for Singapore investors with diversified, index-tracking portfolios across CPF, SRS, and cash accounts.',
    liveLink: 'https://www.autowealth.com.sg/',
    previewImage: 'autowealth/1.png',
    repoUrl: '#',
  },
]

export default PROJECTS
