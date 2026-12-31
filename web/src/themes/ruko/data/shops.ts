import PROJECTS from '@/data/projects'

export interface Shop {
  /** Folder of the project's screenshot and name of its building artwork. */
  id: string
  /** What the shop sells, in a few words. */
  trade: string
  /** Lines painted on the signboard. */
  sign: string[]
  /** The blank signboard in the artwork: left, top, width, height in percent. */
  board: [number, number, number, number]
  /** Height next to its neighbours, as a share of the street's tallest shop. */
  height: number
  /** Awning stripe, taken from the building. */
  color: string
}

/**
 * One building per project, in the order of data/projects.ts. The trade only
 * restates what that file says about the project.
 */
const SHOPS: Record<string, Shop> = {
  Typefn: {
    id: 'typefn',
    trade: 'Typing trainer for software engineers',
    sign: ['Typefn'],
    board: [30.5, 33.7, 39, 13.2],
    height: 0.82,
    color: '#1f4470',
  },
  'Sportsmans Warehouse': {
    id: 'sportsmans-warehouse',
    trade: 'Sporting goods, South Africa',
    sign: ['Sportsmans', 'Warehouse'],
    board: [28.7, 41.8, 40.6, 11.9],
    height: 0.9,
    color: '#1f8f5f',
  },
  'Outdoor Warehouse': {
    id: 'outdoor-warehouse',
    trade: 'Camping and outdoor gear, South Africa',
    sign: ['Outdoor', 'Warehouse'],
    board: [23.4, 41.5, 52.3, 12.4],
    height: 0.96,
    color: '#e07a1f',
  },
  Shelflife: {
    id: 'shelflife',
    trade: 'Sneakers and streetwear, South Africa',
    sign: ['Shelf', 'life'],
    board: [34, 36.9, 31.9, 17.8],
    height: 1,
    color: '#e8574a',
  },
  'Museum Macan': {
    id: 'museum-macan',
    trade: 'Modern art museum, Jakarta',
    sign: ['Museum', 'Macan'],
    board: [35.6, 0.5, 29.8, 23.3],
    height: 0.86,
    color: '#1d9aa8',
  },
  'Woermann Fresh': {
    id: 'woermann-fresh',
    trade: 'Online groceries, Namibia',
    sign: ['Woermann', 'Fresh'],
    board: [21.4, 38.8, 56.2, 11.2],
    height: 0.94,
    color: '#d9473a',
  },
  'Hey Halfway': {
    id: 'hey-halfway',
    trade: 'Used cars from 22 dealerships, South Africa',
    sign: ['Hey Halfway'],
    board: [8.2, 1.6, 84.3, 24.6],
    height: 0.66,
    color: '#1c8f8f',
  },
  Comprimage: {
    id: 'comprimage',
    trade: 'Private image toolkit in the browser',
    sign: ['Comprimage'],
    board: [19.8, 38, 59.3, 9.4],
    height: 0.9,
    color: '#1a93a5',
  },
  aibar: {
    id: 'aibar',
    trade: 'Usage monitor for AI coding tools',
    sign: ['aibar'],
    board: [35.9, 28.6, 29.7, 15],
    height: 0.84,
    color: '#e0603c',
  },
  AutoWealth: {
    id: 'autowealth',
    trade: 'Robo-advisor, Singapore',
    sign: ['Auto', 'Wealth'],
    board: [24.8, 47, 50.9, 11.7],
    height: 0.98,
    color: '#a8556b',
  },
}

export const STREET = PROJECTS.map((project) => {
  const shop = SHOPS[project.name]
  if (!shop) {
    throw new Error(
      `Add a shop for "${project.name}" to themes/ruko/data/shops.ts, see DESIGN.md.`,
    )
  }
  return { ...project, ...shop, anchor: `work-${shop.id}` }
})
