export type NoteHit = {
  path: string
  label: string
  source: string
  count: number
  lastAt: number
}

export type SkillHit = {
  name: string
  count: number
  firstAt: number
}

export type View = 'session' | 'all'

declare module 'claude-code' {
  interface PluginState {
    'memory-lens': {
      notes: NoteHit[]
      skills: SkillHit[]
      view: View
      totalNotes: NoteHit[]
      totalSkills: SkillHit[]
    }
  }
}
