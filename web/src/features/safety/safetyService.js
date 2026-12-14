import * as tus from 'tus-js-client'
import { supabase } from '../../lib/supabase/client'

const BUCKET = 'shiftbridge-safety-site'
const MAX_PHOTO_BYTES = 10 * 1024 * 1024
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const recordColumns = [
  'id',
  'workspace_id',
  'observation_date',
  'record_type',
  'title',
  'description',
  'operational_area',
  'reporter_name',
  'severity',
  'status',
  'created_by',
  'updated_by',
  'resolved_by',
  'archived_by',
  'created_at',
  'updated_at',
  'resolved_at',
  'archived_at',
].join(',')

const photoColumns = [
  'id',
  'workspace_id',
  'safety_site_record_id',
  'object_path',
  'original_name',
  'mime_type',
  'file_size',
  'caption',
  'created_by',
  'updated_by',
  'archived_by',
  'created_at',
  'updated_at',
  'archived_at',
].join(',')

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase environment is not configured.')
  }

  return supabase
}

function cleanOptional(value) {
  const trimmed = String(value ?? '').trim()
  return trimmed || null
}

function safeFilename(filename) {
  const raw = String(filename || 'photo')
  const cleaned = raw
    .normalize('NFKD')
    .replace(/[^\w.\-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

  return cleaned || 'photo'
}

async function addSignedUrl(client, photo) {
  const { data, error } = await client.storage
    .from(BUCKET)
    .createSignedUrl(photo.object_path, 300)

  return {
    ...photo,
    signed_url: data?.signedUrl ?? null,
    signed_url_error: error?.message ?? '',
  }
}

export async function listSafetySiteRecords(workspaceId) {
  const client = requireClient()

  const { data, error } = await client
    .from('safety_site_records')
    .select(recordColumns)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .order('observation_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error

  return data ?? []
}

export async function createSafetySiteRecord({
  workspaceId,
  observationDate,
  recordType,
  title,
  description,
  operationalArea,
  reporterName,
  severity,
  userId,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('safety_site_records')
    .insert({
      workspace_id: workspaceId,
      observation_date: observationDate,
      record_type: recordType,
      title: title.trim(),
      description: cleanOptional(description),
      operational_area: cleanOptional(operationalArea),
      reporter_name: cleanOptional(reporterName),
      severity,
      status: 'open',
      created_by: userId,
      updated_by: userId,
    })
    .select(recordColumns)
    .single()

  if (error) throw error

  return data
}

export async function updateSafetySiteRecord({
  id,
  workspaceId,
  observationDate,
  recordType,
  title,
  description,
  operationalArea,
  reporterName,
  severity,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('safety_site_records')
    .update({
      observation_date: observationDate,
      record_type: recordType,
      title: title.trim(),
      description: cleanOptional(description),
      operational_area: cleanOptional(operationalArea),
      reporter_name: cleanOptional(reporterName),
      severity,
    })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .eq('status', 'open')
    .is('archived_at', null)
    .select(recordColumns)
    .single()

  if (error) throw error

  return data
}

export async function setSafetySiteStatus({
  id,
  workspaceId,
  status,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('safety_site_records')
    .update({ status })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .select(recordColumns)
    .single()

  if (error) throw error

  return data
}

export async function archiveSafetySiteRecord({
  id,
  workspaceId,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('safety_site_records')
    .update({
      archived_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .select(recordColumns)
    .single()

  if (error) throw error

  return data
}

export async function listSafetySitePhotos(workspaceId) {
  const client = requireClient()

  const { data, error } = await client
    .from('safety_site_photos')
    .select(photoColumns)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .order('created_at', { ascending: true })

  if (error) throw error

  return Promise.all(
    (data ?? []).map((photo) => addSignedUrl(client, photo)),
  )
}

export async function uploadSafetySitePhoto({
  workspaceId,
  recordId,
  file,
  userId,
  onProgress,
}) {
  const client = requireClient()

  if (!file) {
    throw new Error('Select a photo first.')
  }

  if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
    throw new Error('Photo must be JPEG, PNG, or WebP.')
  }

  if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) {
    throw new Error('Photo must be larger than 0 bytes and no more than 10 MB.')
  }

  const { data: sessionData, error: sessionError } =
    await client.auth.getSession()

  if (sessionError) {
    throw sessionError
  }

  const accessToken = sessionData?.session?.access_token

  if (!accessToken) {
    throw new Error('Authenticated session required for photo upload.')
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL

  if (!supabaseUrl) {
    throw new Error('Supabase URL is not configured.')
  }

  const projectId = new URL(supabaseUrl).hostname.split('.')[0]

  if (!projectId) {
    throw new Error('Unable to resolve Supabase project ID.')
  }

  const photoId = crypto.randomUUID()
  const filename = safeFilename(file.name)
  const objectPath = `${workspaceId}/${recordId}/${photoId}/${filename}`

  const endpoint =
    `https://${projectId}.storage.supabase.co/storage/v1/upload/resumable`

  onProgress?.(0)

  await new Promise((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint,
      retryDelays: [0, 3000, 5000, 10000, 20000],

      headers: {
        authorization: `Bearer ${accessToken}`,
      },

      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,

      metadata: {
        bucketName: BUCKET,
        objectName: objectPath,
        contentType: file.type,
        cacheControl: '3600',
      },

      chunkSize: 6 * 1024 * 1024,

      onError(error) {
        reject(error)
      },

      onProgress(bytesUploaded, bytesTotal) {
        const percentage =
          bytesTotal > 0
            ? Math.round((bytesUploaded / bytesTotal) * 100)
            : 0

        onProgress?.(
          Math.max(0, Math.min(100, percentage)),
        )
      },

      onSuccess() {
        onProgress?.(100)
        resolve()
      },
    })

    upload
      .findPreviousUploads()
      .then((previousUploads) => {
        if (previousUploads.length > 0) {
          upload.resumeFromPreviousUpload(previousUploads[0])
        }

        upload.start()
      })
      .catch(reject)
  })

  const { data: metadata, error: metadataError } = await client
    .from('safety_site_photos')
    .insert({
      id: photoId,
      workspace_id: workspaceId,
      safety_site_record_id: recordId,
      object_path: objectPath,
      original_name: file.name,
      mime_type: file.type,
      file_size: file.size,
      caption: null,
      created_by: userId,
      updated_by: userId,
    })
    .select(photoColumns)
    .single()

  if (metadataError) {
    await client.storage.from(BUCKET).remove([objectPath])
    throw metadataError
  }

  return addSignedUrl(client, metadata)
}

export async function refreshPhotoSignedUrl(photo) {
  const client = requireClient()
  return addSignedUrl(client, photo)
}

export async function archiveSafetySitePhoto({
  id,
  workspaceId,
  objectPath,
}) {
  const client = requireClient()

  const { data, error } = await client
    .from('safety_site_photos')
    .update({
      archived_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('archived_at', null)
    .select(photoColumns)
    .single()

  if (error) throw error

  const { error: cleanupError } = await client.storage
    .from(BUCKET)
    .remove([objectPath])

  return {
    metadata: data,
    cleanupError: cleanupError?.message ?? '',
  }
}