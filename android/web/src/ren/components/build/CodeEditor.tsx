/**
 * The Build Studio's editor: @uiw/react-codemirror with a Oubli theme per appearance (createTheme from
 * @uiw/codemirror-themes), the file's language resolved from its name through @codemirror/language-data
 * (`LanguageDescription.matchFilename` + `load()`), and ⌘S / Ctrl+S bound to save.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import CodeMirror, { EditorView, Prec, keymap, type Extension } from '@uiw/react-codemirror'
import { createTheme } from '@uiw/codemirror-themes'
import { LanguageDescription } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { tags as t } from '@lezer/highlight'

const MONO = '"Fragment Mono", ui-monospace, SFMono-Regular, Menlo, monospace'

const renLight = createTheme({
  theme: 'light',
  settings: {
    background: 'transparent',
    foreground: '#111114',
    caret: '#F05206',
    selection: '#FF6B1A26',
    selectionMatch: '#FF6B1A1A',
    lineHighlight: '#FF6B1A0A',
    gutterBackground: 'transparent',
    gutterForeground: '#9A9791',
    gutterActiveForeground: '#111114',
    gutterBorder: 'transparent',
    fontFamily: MONO,
  },
  styles: [
    { tag: t.comment, color: '#8A867F', fontStyle: 'italic' },
    { tag: [t.keyword, t.modifier, t.controlKeyword, t.operatorKeyword], color: '#D94704', fontWeight: '600' },
    { tag: [t.string, t.special(t.string), t.regexp], color: '#117A4B' },
    { tag: [t.number, t.bool, t.null, t.atom], color: '#B8335F' },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.function(t.variableName))], color: '#A34808' },
    { tag: [t.typeName, t.className, t.namespace, t.definition(t.typeName)], color: '#7E390B' },
    { tag: [t.tagName, t.angleBracket], color: '#F05206' },
    { tag: t.attributeName, color: '#A34808' },
    { tag: [t.propertyName], color: '#4C4A47' },
    { tag: [t.operator, t.punctuation, t.separator, t.bracket], color: '#6E6B66' },
    { tag: [t.heading], color: '#111114', fontWeight: '700' },
    { tag: [t.link, t.url], color: '#F05206', textDecoration: 'underline' },
    { tag: t.invalid, color: '#D92D3A' },
  ],
})

const renDark = createTheme({
  theme: 'dark',
  settings: {
    background: 'transparent',
    foreground: '#F0EDE7',
    caret: '#FF832B',
    selection: '#FF6B1A33',
    selectionMatch: '#FF6B1A22',
    lineHighlight: '#FF6B1A0E',
    gutterBackground: 'transparent',
    gutterForeground: '#686764',
    gutterActiveForeground: '#F5F3EF',
    gutterBorder: 'transparent',
    fontFamily: MONO,
  },
  styles: [
    { tag: t.comment, color: '#787773', fontStyle: 'italic' },
    { tag: [t.keyword, t.modifier, t.controlKeyword, t.operatorKeyword], color: '#FF832B', fontWeight: '600' },
    { tag: [t.string, t.special(t.string), t.regexp], color: '#5ED496' },
    { tag: [t.number, t.bool, t.null, t.atom], color: '#FFB86B' },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.function(t.variableName))], color: '#F5C487' },
    { tag: [t.typeName, t.className, t.namespace, t.definition(t.typeName)], color: '#FFA763' },
    { tag: [t.tagName, t.angleBracket], color: '#FF832B' },
    { tag: t.attributeName, color: '#F5C487' },
    { tag: [t.propertyName], color: '#DCD8D0' },
    { tag: [t.operator, t.punctuation, t.separator, t.bracket], color: '#9A9791' },
    { tag: [t.heading], color: '#F5F3EF', fontWeight: '700' },
    { tag: [t.link, t.url], color: '#FF832B', textDecoration: 'underline' },
    { tag: t.invalid, color: '#FF6870' },
  ],
})

/** Layout only (sizes and spacing); colours come from the theme above. */
const layout = EditorView.theme({
  '&': { height: '100%', fontSize: '13px' },
  '.cm-scroller': { lineHeight: '1.65', fontFamily: MONO },
  '.cm-content': { padding: '14px 0' },
  '.cm-gutters': { paddingLeft: '8px' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 12px 0 4px', minWidth: '32px' },
  '&.cm-focused': { outline: 'none' },
})

/** Whether the document is in a dark appearance (`.dark` on <html>, set by applyThemeClasses for Dark and dark Glass). */
function useDocumentDark() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    const root = document.documentElement
    const observer = new MutationObserver(() => setDark(root.classList.contains('dark')))
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return dark
}

/** The language support for a file name, loaded on demand; null for plain text. */
function useLanguage(path: string) {
  const [language, setLanguage] = useState<{ path: string; extension: Extension } | null>(null)
  useEffect(() => {
    let current = true
    const description = LanguageDescription.matchFilename(languages, path.split('/').pop() || path)
    if (!description) { setLanguage(null); return }
    description.load().then((support) => { if (current) setLanguage({ path, extension: support }) })
      .catch(() => { if (current) setLanguage(null) })
    return () => { current = false }
  }, [path])
  return language?.path === path ? language.extension : null
}

export function languageName(path: string): string {
  return LanguageDescription.matchFilename(languages, path.split('/').pop() || path)?.name ?? 'Plain text'
}

export function CodeEditor({ path, value, onChange, onSave, readOnly = false, autoFocus = false }: {
  path: string
  value: string
  onChange: (value: string) => void
  onSave: () => void
  readOnly?: boolean
  /** Puts the keyboard in the editor when it mounts. */
  autoFocus?: boolean
}) {
  const dark = useDocumentDark()
  const language = useLanguage(path)
  const saveRef = useRef(onSave)
  saveRef.current = onSave
  const extensions = useMemo(() => [
    layout,
    EditorView.lineWrapping,
    Prec.highest(keymap.of([{ key: 'Mod-s', preventDefault: true, run: () => { saveRef.current(); return true } }])),
    ...(language ? [language] : []),
  ], [language])
  return (
    <CodeMirror
      className="h-full min-h-0 [&_.cm-editor]:h-full"
      height="100%"
      value={value}
      theme={dark ? renDark : renLight}
      extensions={extensions}
      editable={!readOnly}
      readOnly={readOnly}
      autoFocus={autoFocus}
      onChange={onChange}
      basicSetup={{ highlightActiveLine: true, highlightActiveLineGutter: true, foldGutter: true, bracketMatching: true,
        closeBrackets: true, autocompletion: true, indentOnInput: true, tabSize: 2 }}
    />
  )
}
