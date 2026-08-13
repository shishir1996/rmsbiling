import { createClient, SupabaseClient } from "@supabase/supabase-js"

let _client: SupabaseClient | null = null

function getClient(): SupabaseClient {
  if (!_client) {
    _client = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
  }
  return _client
}

const BUCKET = "uploads"

export async function uploadFile(
  folder: string,
  fileName: string,
  fileBuffer: Buffer,
  contentType: string
): Promise<string> {
  const path = `${folder}/${fileName}`
  const { error } = await getClient().storage.from(BUCKET).upload(path, fileBuffer, {
    contentType,
    upsert: false,
  })
  if (error) throw new Error(`Upload failed: ${error.message}`)
  const { data } = getClient().storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}

export async function deleteFile(pathOrUrl: string): Promise<void> {
  const path = extractStoragePath(pathOrUrl)
  await getClient().storage.from(BUCKET).remove([path])
}

export async function downloadFileAsBuffer(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const ab = await res.arrayBuffer()
    return Buffer.from(ab)
  } catch {
    return null
  }
}

function extractStoragePath(urlOrPath: string): string {
  if (urlOrPath.startsWith("http")) {
    const marker = `/object/public/${BUCKET}/`
    const idx = urlOrPath.indexOf(marker)
    if (idx !== -1) return urlOrPath.substring(idx + marker.length)
    return urlOrPath
  }
  return urlOrPath.replace(/^\//, "")
}
