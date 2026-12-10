const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l')

export function searchLocations(locations, query, locale) {
  const words = normalize(query).trim().split(/\s+/).filter(Boolean)
  return locations.filter(location => {
    const text = normalize(location.name + ' ' + location.address)
    return words.every(word => text.includes(word))
  }).sort((a, b) => a.name.localeCompare(b.name, locale) || a.address.localeCompare(b.address, locale) || a.id.localeCompare(b.id))
}
