/**
 * Chains big enough that a coffee person isn't looking for them. Kept by name on
 * purpose: the `chain` kind also covers small local roasters with a few shops
 * (Stereoscope, MoonGoat, Portola), which belong up front.
 */
const BIG_COFFEE_CHAINS = /^(starbucks|tim hortons|dunkin|mcdonald'?s|mccaf[eé]|peet'?s|philz|the coffee bean|coffee bean & tea leaf|dutch bros|panera|corner bakery|paris baguette|tous les jours|85 ?°c|krispy kreme|costa coffee|second cup|country style|coffee time|caribou|scooter'?s|biggby|7 brew|the human bean|ziggi'?s|tully'?s|gloria jean'?s|java city|einstein bros|pret a manger|joe & the juice|capital one caf|barnes & noble|cinnaholic|nordstrom|wfm coffee|specialty'?s caf)/i

export const isBigCoffeeChain = (name: string) => BIG_COFFEE_CHAINS.test(name.trim().replace(/’/g, "'"))
