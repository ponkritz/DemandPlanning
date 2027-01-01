import type { AppState } from './domain'
import { withoutMyViews } from './myViews'

function saveBlob(contents: BlobPart, mime: string, filename: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: mime }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function exportStateJson(state: AppState) {
  // SET-17: the data of My views stays on this computer.
  saveBlob(JSON.stringify(withoutMyViews(state), null, 2), 'application/json', `demand-planning-backup-${new Date().toISOString().slice(0, 10)}.json`)
}

export function downloadJsonText(contents: string, filename: string) {
  saveBlob(contents, 'application/json', filename)
}

export function downloadCsv(contents: string, filename: string) {
  saveBlob(`﻿${contents}`, 'text/csv;charset=utf-8', filename)
}

export function downloadMarkdown(contents: string, filename: string) {
  saveBlob(contents, 'text/markdown;charset=utf-8', filename)
}

export function downloadXlsx(contents: Uint8Array, filename: string) {
  saveBlob(contents as BlobPart, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename)
}

export function downloadDocx(contents: Uint8Array, filename: string) {
  saveBlob(contents as BlobPart, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', filename)
}

export function downloadPptx(contents: Uint8Array, filename: string) {
  saveBlob(contents as BlobPart, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', filename)
}

export function downloadJson(contents: string, filename: string) {
  saveBlob(contents, 'application/json;charset=utf-8', filename)
}

export function downloadPng(contents: Blob, filename: string) {
  saveBlob(contents, 'image/png', filename)
}
