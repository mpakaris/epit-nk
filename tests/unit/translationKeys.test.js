import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import en from '../../messages/en.json'

// tests/i18n.test.js keeps the three files in step; this one catches a key that code asks for
// and no file has. It sees literal keys only, not computed ones.
const exists = key => key.split('.').reduce((node, part) => node?.[part], en) !== undefined

describe('translation keys used in code', () => {
  it('all exist', () => {
    const missing = []
    for (const name of readdirSync('src', { recursive: true })) {
      if (!/\.jsx?$/.test(name)) continue
      const source = readFileSync(`src/${name}`, 'utf8')
      const translators = {}
      for (const [, variable, namespace] of source.matchAll(/const (\w+)\s*=\s*useTranslations\(\s*(?:'([\w.]+)')?\s*\)/g)) {
        (translators[variable] ||= new Set()).add(namespace || '')
      }
      for (const [variable, namespaces] of Object.entries(translators)) {
        const calls = new RegExp(`(?<![\\w.])${variable}(?:\\.rich|\\.raw)?\\(\\s*'([\\w.]+)'\\s*[,)]`, 'g')
        for (const [, key] of source.matchAll(calls)) {
          // one file may declare the same variable in several components
          if (![...namespaces].some(ns => exists(ns ? `${ns}.${key}` : key))) missing.push(`${[...namespaces].join('|')}.${key} in ${name}`)
        }
      }
    }
    expect(missing).toEqual([])
  })
})
