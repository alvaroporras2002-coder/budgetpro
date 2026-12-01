export const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key)
export const copyData = value => JSON.parse(JSON.stringify(value))

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}
