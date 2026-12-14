import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import fos from '@forge/object-store';
import { randomUUID } from 'node:crypto';
import { kvs, WhereConditions } from '@forge/kvs';

const SAFETY_PHOTO_KEY_PREFIX =
  'safety-photo/';

const SAFETY_PHOTO_MAX_BYTES =
  5 * 1024 * 1024;

const SAFETY_PHOTO_MAX_PER_REQUEST = 3;

const normalizeSafetyPhotoChecksumType = (
  value
) => {
  const normalized = String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  if (
    ![
      'SHA1',
      'SHA256',
      'CRC32',
      'CRC32C',
    ].includes(normalized)
  ) {
    throw new Error(
      'Unsupported safety photo checksum type.'
    );
  }

  return normalized;
};

/*
 * P3 photo object project isolation
 *
 * New object keys are namespaced by Jira project id.
 *
 * New:
 *   safety-photo/<project-id>/<uuid>
 *
 * Legacy:
 *   safety-photo/<timestamp>-<uuid>
 *
 * Legacy keys remain readable only when the key is actually
 * referenced by a handover belonging to the current project.
 */
const getSafetyPhotoProjectPrefix = (
  projectId
) => {
  const normalizedProjectId =
    String(projectId || '').trim();

  if (!normalizedProjectId) {
    throw new Error(
      'Jira project id is required for safety photos.'
    );
  }

  return (
    SAFETY_PHOTO_KEY_PREFIX +
    encodeURIComponent(
      normalizedProjectId
    ) +
    '/'
  );
};

const normalizeSafetyPhotoInputKeys = (
  keys
) =>
  [
    ...new Set(
      (Array.isArray(keys) ? keys : [])
        .map((key) =>
          String(key || '').trim()
        )
        .filter(Boolean)
    ),
  ];

const isLegacySafetyPhotoKey = (
  key
) => {
  const normalized =
    String(key || '').trim();

  if (
    !normalized.startsWith(
      SAFETY_PHOTO_KEY_PREFIX
    )
  ) {
    return false;
  }

  const remainder =
    normalized.slice(
      SAFETY_PHOTO_KEY_PREFIX.length
    );

  return (
    remainder.length > 0 &&
    !remainder.includes('/')
  );
};

const getProjectReferencedSafetyPhotoKeys =
  async (projectId) => {
    const referencedKeys =
      new Set();

    let cursor = null;
    const seenCursors =
      new Set();

    while (true) {
      let query = kvs
        .query()
        .where(
          'key',
          WhereConditions.beginsWith(
            getHandoverPrefix(
              projectId
            )
          )
        )
        .limit(
          HANDOVER_QUERY_PAGE_SIZE
        );

      if (cursor) {
        query =
          query.cursor(cursor);
      }

      const page =
        await query.getMany();

      const results =
        Array.isArray(
          page?.results
        )
          ? page.results
          : [];

      results.forEach((item) => {
        const handover =
          item?.value;

        const conditions =
          Array.isArray(
            handover?.safetyConditions
          )
            ? handover.safetyConditions
            : [];

        conditions.forEach(
          (condition) => {
            const photos =
              Array.isArray(
                condition?.photos
              )
                ? condition.photos
                : [];

            photos.forEach((photo) => {
              const key =
                String(
                  photo?.key || ''
                ).trim();

              if (key) {
                referencedKeys.add(
                  key
                );
              }
            });
          }
        );
      });

      const nextCursor =
        page?.nextCursor;

      if (!nextCursor) {
        break;
      }

      if (
        seenCursors.has(
          nextCursor
        )
      ) {
        throw new Error(
          'Safety photo reference pagination returned a repeated cursor.'
        );
      }

      seenCursors.add(
        nextCursor
      );

      cursor =
        nextCursor;
    }

    return referencedKeys;
  };

const authorizeProjectSafetyPhotoKeys =
  async (
    keys,
    projectId
  ) => {
    const normalizedKeys =
      normalizeSafetyPhotoInputKeys(
        keys
      );

    if (
      normalizedKeys.length === 0
    ) {
      return [];
    }

    const projectPrefix =
      getSafetyPhotoProjectPrefix(
        projectId
      );

    const legacyRequested =
      normalizedKeys.some(
        isLegacySafetyPhotoKey
      );

    const referencedKeys =
      legacyRequested
        ? await getProjectReferencedSafetyPhotoKeys(
            projectId
          )
        : new Set();

    for (const key of normalizedKeys) {
      if (
        key.startsWith(
          projectPrefix
        )
      ) {
        continue;
      }

      if (
        isLegacySafetyPhotoKey(
          key
        ) &&
        referencedKeys.has(key)
      ) {
        continue;
      }

      throw new Error(
        'Safety photo key does not belong to the current Jira project.'
      );
    }

    return normalizedKeys;
  };

export const generateSafetyPhotoUploadUrls =
  async (
    objectMetadata = [],
    projectId
  ) => {
    const items = Array.isArray(objectMetadata)
      ? objectMetadata
      : [];

    if (items.length === 0) {
      return {};
    }

    if (
      items.length >
      SAFETY_PHOTO_MAX_PER_REQUEST
    ) {
      throw new Error(
        'Maximum 3 safety photos per upload.'
      );
    }

    const entries = [];

    for (const metadata of items) {
      const length =
        Number(metadata?.length) || 0;

      if (
        length <= 0 ||
        length > SAFETY_PHOTO_MAX_BYTES
      ) {
        throw new Error(
          'Safety photo must be 5 MB or smaller.'
        );
      }

      const checksum = String(
        metadata?.checksum || ''
      ).trim();

      if (!checksum) {
        throw new Error(
          'Safety photo checksum is required.'
        );
      }

      const checksumType =
        normalizeSafetyPhotoChecksumType(
          metadata?.checksumType
        );

      const key =
        getSafetyPhotoProjectPrefix(
          projectId
        ) +
        Date.now() +
        '-' +
        randomUUID();

      const response =
        await fos.createUploadUrl({
          key,
          length,
          checksum,
          checksumType,
          overwrite: false,
        });

      if (!response?.url) {
        throw new Error(
          'Failed to create safety photo upload URL.'
        );
      }

      entries.push([
        response.url,
        {
          key,
          length,
          checksum,
          checksumType:
            metadata?.checksumType ||
            checksumType,
          overwrite: false,
        },
      ]);
    }

    return Object.fromEntries(entries);
  };

export const generateSafetyPhotoDownloadUrls =
  async (
    keys = [],
    projectId
  ) => {
    const safeKeys =
      await authorizeProjectSafetyPhotoKeys(
        keys,
        projectId
      );

    const entries = [];

    for (const key of safeKeys) {
      const response =
        await fos.createDownloadUrl(key);

      if (!response?.url) {
        throw new Error(
          'Failed to create safety photo download URL.'
        );
      }

      entries.push([
        response.url,
        key,
      ]);
    }

    return Object.fromEntries(entries);
  };

export const deleteSafetyPhotos =
  async (
    keys = [],
    projectId
  ) => {
    const safeKeys =
      await authorizeProjectSafetyPhotoKeys(
        keys,
        projectId
      );

    for (const key of safeKeys) {
      await fos.delete(key);
    }
  };

const resolver = new Resolver();

const getObjectStoreResolverArgs = (
  request
) => {
  if (Array.isArray(request)) {
    return request;
  }

  if (Array.isArray(request?.allObjectMetadata)) {
    return request.allObjectMetadata;
  }

  if (Array.isArray(request?.keys)) {
    return request.keys;
  }

  if (Array.isArray(request?.payload)) {
    return request.payload;
  }

  if (Array.isArray(request?.payload?.allObjectMetadata)) {
    return request.payload.allObjectMetadata;
  }

  if (Array.isArray(request?.payload?.keys)) {
    return request.payload.keys;
  }

  return [];
};

resolver.define(
  'safety-photo-upload',
  async (request) => {
    const project = await assertProjectPermissions(
      request,
      PROJECT_PERMISSION_SETS.OPERATE
    );
    const objectMetadata =
      getObjectStoreResolverArgs(
        request
      );
return generateSafetyPhotoUploadUrls(
      objectMetadata,
      project.id
    );
  }
);

resolver.define(
  'safety-photo-download',
  async (request) => {
    const project = await assertProjectPermissions(
      request,
      PROJECT_PERMISSION_SETS.READ
    );
    const keys =
      getObjectStoreResolverArgs(
        request
      );

    return generateSafetyPhotoDownloadUrls(
      keys,
      project.id
    );
  }
);

resolver.define(
  'safety-photo-delete',
  async (request) => {
    const project = await assertProjectPermissions(
      request,
      PROJECT_PERMISSION_SETS.OPERATE
    );
    const keys =
      getObjectStoreResolverArgs(
        request
      );

    return deleteSafetyPhotos(
      keys,
      project.id
    );
  }
);

const HANDOVER_STATES = Object.freeze({
  DRAFT: 'DRAFT',
  AWAITING_ACCEPTANCE: 'AWAITING_ACCEPTANCE',
  ACCEPTED: 'ACCEPTED',
});

const WORKFLOW_TRANSITIONS = Object.freeze({
  [HANDOVER_STATES.DRAFT]: [HANDOVER_STATES.AWAITING_ACCEPTANCE],
  [HANDOVER_STATES.AWAITING_ACCEPTANCE]: [HANDOVER_STATES.ACCEPTED],
  [HANDOVER_STATES.ACCEPTED]: [],
});

const getHandoverState = (handover) => {
  const state = handover?.state || HANDOVER_STATES.DRAFT;

  if (!Object.values(HANDOVER_STATES).includes(state)) {
    throw new Error(`Unknown handover state: ${state}.`);
  }

  return state;
};

const assertWorkflowTransition = (currentState, nextState) => {
  const allowed = WORKFLOW_TRANSITIONS[currentState] || [];

  if (!allowed.includes(nextState)) {
    throw new Error(
      `Invalid workflow transition: ${currentState} -> ${nextState}.`
    );
  }
};

const getProject = (req) => {
  const project = req?.context?.extension?.project;

  if (!project?.id || !project?.key) {
    throw new Error('Jira project context is unavailable.');
  }

  return project;
};

/*
 * P1 backend authorization hardening
 *
 * Read access:
 *   BROWSE_PROJECTS
 *
 * Operational mutations:
 *   BROWSE_PROJECTS + EDIT_ISSUES
 *
 * Settings administration:
 *   BROWSE_PROJECTS + ADMINISTER_PROJECTS
 *
 * Security decision is performed server-side using
 * the invoking Jira user's permissions.
 */
const PROJECT_PERMISSION_SETS = Object.freeze({
  READ: Object.freeze([
    'BROWSE_PROJECTS',
  ]),

  OPERATE: Object.freeze([
    'BROWSE_PROJECTS',
    'EDIT_ISSUES',
  ]),

  ADMIN: Object.freeze([
    'BROWSE_PROJECTS',
    'ADMINISTER_PROJECTS',
  ]),
});

const assertProjectPermissions = async (
  req,
  requiredPermissions
) => {
  const project = getProject(req);

  const accountId = String(
    req?.context?.accountId || ''
  ).trim();

  if (!accountId) {
    throw new Error(
      'Authenticated Jira user is required.'
    );
  }

  const permissionKeys = [
    ...new Set(
      (
        Array.isArray(requiredPermissions)
          ? requiredPermissions
          : []
      )
        .map((value) =>
          String(value || '').trim()
        )
        .filter(Boolean)
    ),
  ];

  if (permissionKeys.length === 0) {
    throw new Error(
      'ShiftBridge permission policy is unavailable.'
    );
  }

  const permissionQuery =
    permissionKeys.join(',');

  const response =
    await api
      .asUser()
      .requestJira(
        route`/rest/api/3/mypermissions?projectId=${project.id}&permissions=${permissionQuery}`,
        {
          headers: {
            Accept: 'application/json',
          },
        }
      );

  if (!response.ok) {
    throw new Error(
      `Unable to verify Jira project permissions (HTTP ${response.status}).`
    );
  }

  const result = await response.json();

  const missingPermissions =
    permissionKeys.filter(
      (permissionKey) =>
        !result?.permissions?.[
          permissionKey
        ]?.havePermission
    );

  if (missingPermissions.length > 0) {
    throw new Error(
      `ShiftBridge permission denied: ${missingPermissions.join(', ')}.`
    );
  }

  return project;
};

const DEFAULT_SETTINGS = Object.freeze({
  projectDisplayName: '',
  shiftLabels: Object.freeze({
    day: 'Day Shift',
    night: 'Night Shift',
  }),
  productionStatusLabels: Object.freeze({
    normal: 'Normal',
    reduced: 'Reduced',
    stopped: 'Stopped',
    critical: 'Critical',
  }),
});

const getSettingsKey = (projectId) =>
  `settings:${projectId}`;

const cleanSettingsLabel = (
  value,
  fallback = ''
) => {
  const cleaned = String(value || '')
    .trim()
    .slice(0, 80);

  return cleaned || fallback;
};

const normalizeSettings = (
  value,
  project
) => ({
  projectId: project.id,
  projectKey: project.key,

  projectDisplayName:
    cleanSettingsLabel(
      value?.projectDisplayName
    ),

  shiftLabels: {
    day: cleanSettingsLabel(
      value?.shiftLabels?.day,
      DEFAULT_SETTINGS.shiftLabels.day
    ),

    night: cleanSettingsLabel(
      value?.shiftLabels?.night,
      DEFAULT_SETTINGS.shiftLabels.night
    ),
  },

  productionStatusLabels: {
    normal: cleanSettingsLabel(
      value?.productionStatusLabels?.normal,
      DEFAULT_SETTINGS
        .productionStatusLabels
        .normal
    ),

    reduced: cleanSettingsLabel(
      value?.productionStatusLabels?.reduced,
      DEFAULT_SETTINGS
        .productionStatusLabels
        .reduced
    ),

    stopped: cleanSettingsLabel(
      value?.productionStatusLabels?.stopped,
      DEFAULT_SETTINGS
        .productionStatusLabels
        .stopped
    ),

    critical: cleanSettingsLabel(
      value?.productionStatusLabels?.critical,
      DEFAULT_SETTINGS
        .productionStatusLabels
        .critical
    ),
  },
});

const normalizeSafetyPhotos = (
  photos,
  projectId
) =>
  (Array.isArray(photos) ? photos : [])
    .slice(0, 3)
    .map((photo) => {
      const key = String(photo?.key || '').trim();
      const mimeType = String(photo?.mimeType || '').trim();
      const size = Math.max(0, Number(photo?.size) || 0);

      if (
        !key.startsWith(
          getSafetyPhotoProjectPrefix(
            projectId
          )
        ) ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType) ||
        size <= 0 ||
        size > 5 * 1024 * 1024
      ) {
        return null;
      }

      return {
        key,
        name: String(photo?.name || 'Safety photo')
          .trim()
          .slice(0, 180),
        mimeType,
        size,
        uploadedAt: String(photo?.uploadedAt || '').trim() || null,
      };
    })
    .filter(Boolean);

// P0 handover history pagination
// QA page size is intentionally 5 so the existing
// development dataset must traverse multiple KVS pages.
// After QA PASS this will be promoted to 100.
const HANDOVER_QUERY_PAGE_SIZE = 100;

const getHandoverPrefix = (projectId) =>
  `handover:${projectId}:`;

const getHandoverKey = (projectId, id) =>
  `${getHandoverPrefix(projectId)}${id}`;

const getCreatedAtMs = (handover) => {
  const value = Date.parse(handover?.createdAt || '');

  return Number.isFinite(value) ? value : 0;
};

resolver.define('getSettings', async (req) => {
  const project = await assertProjectPermissions(
    req,
    PROJECT_PERMISSION_SETS.READ
  );

  const stored = await kvs.get(
    getSettingsKey(project.id)
  );

  return normalizeSettings(
    stored,
    project
  );
});

resolver.define('saveSettings', async (req) => {
  const project = await assertProjectPermissions(
    req,
    PROJECT_PERMISSION_SETS.ADMIN
  );

  const settings = normalizeSettings(
    req?.payload?.settings || {},
    project
  );

  const saved = {
    ...settings,
    updatedAt: new Date().toISOString(),
    updatedBy:
      req.context?.accountId || null,
  };

  await kvs.set(
    getSettingsKey(project.id),
    saved
  );

  return saved;
});

resolver.define('saveHandover', async (req) => {
  const project = await assertProjectPermissions(
    req,
    PROJECT_PERMISSION_SETS.OPERATE
  );
  const payload = req?.payload?.handover;

  if (!payload) {
    throw new Error('Handover data is required.');
  }

  const handoverDate = String(
    payload.handoverDate || ''
  ).trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(handoverDate)) {
    throw new Error(
      'Handover Date is required and must use YYYY-MM-DD.'
    );
  }

  const [year, month, day] =
    handoverDate.split('-').map(Number);

  const parsedHandoverDate = new Date(
    Date.UTC(year, month - 1, day)
  );

  if (
    parsedHandoverDate.getUTCFullYear() !== year ||
    parsedHandoverDate.getUTCMonth() + 1 !== month ||
    parsedHandoverDate.getUTCDate() !== day
  ) {
    throw new Error('Handover Date is invalid.');
  }

  const outgoingPerson = String(
    payload.outgoingPerson || ''
  ).trim();

  const incomingPerson = String(
    payload.incomingPerson || ''
  ).trim();

  if (!outgoingPerson) {
    throw new Error(
      'Outgoing Person is required.'
    );
  }

  if (!incomingPerson) {
    throw new Error(
      'Incoming Person is required.'
    );
  }

  if (
    outgoingPerson.toLowerCase() ===
    incomingPerson.toLowerCase()
  ) {
    throw new Error(
      'Outgoing Person and Incoming Person must be different.'
    );
  }

  if (
    Array.isArray(payload.outstandingActions) &&
    payload.outstandingActions.some(
      (item) =>
        !String(item?.title || '').trim()
    )
  ) {
    throw new Error(
      'Every outstanding action requires a title.'
    );
  }

  /*
   * P2 action completion integrity
   *
   * New actions must not enter the system as Done.
   * Completion must pass through completeAction so that
   * completedAt and completedBy are generated server-side.
   */
  if (
    Array.isArray(payload.outstandingActions) &&
    payload.outstandingActions.some(
      (item) =>
        String(item?.status || '')
          .trim() === 'Done'
    )
  ) {
    throw new Error(
      'New outstanding actions cannot be created as Done. Save them as Open or In Progress, then use Mark Done.'
    );
  }

  if (
    Array.isArray(payload.safetyConditions) &&
    payload.safetyConditions.some(
      (item) =>
        !String(item?.location || '').trim() &&
        !String(item?.note || '').trim()
    )
  ) {
    throw new Error(
      'Every safety condition requires a location or note.'
    );
  }

  if (
    Array.isArray(payload.equipment) &&
    payload.equipment.some(
      (item) =>
        !String(item?.code || '').trim()
    )
  ) {
    throw new Error(
      'Every equipment entry requires an equipment code.'
    );
  }

  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const handover = {
    id,
    projectId: project.id,
    projectKey: project.key,
    state: HANDOVER_STATES.DRAFT,

    shift: payload.shift || 'Day Shift',
    handoverDate,
    outgoingPerson,
    incomingPerson,
    productionStatus: [
      'Normal',
      'Reduced',
      'Stopped',
      'Critical',
    ].includes(payload.productionStatus)
      ? payload.productionStatus
      : 'Normal',
    productionNote: String(payload.productionNote || '').trim(),
    operationalNotes: String(payload.operationalNotes || '').trim(),
    outstandingActions: Array.isArray(payload.outstandingActions)
      ? payload.outstandingActions
          .map((item, index) => ({
            actionId: item?.actionId
              ? String(item.actionId).trim()
              : `${id}:action:${index}`,
            originHandoverId: item?.originHandoverId
              ? String(item.originHandoverId).trim()
              : id,
            sourceHandoverId: item?.sourceHandoverId
              ? String(item.sourceHandoverId).trim()
              : null,
            ageInShifts: Math.max(
              0,
              Number(item?.ageInShifts) || 0
            ),
            carriedOver: Boolean(item?.carriedOver),
            title: String(item?.title || '').trim(),
            description: String(item?.description || '').trim(),
            owner: String(item?.owner || '').trim(),
            status: [
              'Open',
              'In Progress',
            ].includes(item?.status)
              ? item.status
              : 'Open',
            critical: Boolean(item?.critical),
            // P2 action completion integrity
            // Completion metadata is server-owned.
            completedAt: null,
            completedBy: null,
          }))
          .filter(
            (item) =>
              item.title ||
              item.description ||
              item.owner
          )
      : [],
    safetyConditions: Array.isArray(payload.safetyConditions)
      ? payload.safetyConditions
          .map((item) => ({
            category: [
              'Ground / Surface',
              'Road / Access',
              'Restricted Area',
              'Lighting',
              'Visibility / Weather',
              'Other',
            ].includes(item?.category)
              ? item.category
              : 'Other',
            location: String(item?.location || '').trim(),
            note: String(item?.note || '').trim(),
            critical: Boolean(item?.critical),
            photos: normalizeSafetyPhotos(
              item?.photos,
              project.id
            ),
          }))
          .filter(
            (item) =>
              item.location ||
              item.note ||
              item.critical
          )
      : [],
    equipment: Array.isArray(payload.equipment)
      ? payload.equipment
          .map((item) => ({
            code: String(item?.code || '').trim(),
            status: [
              'Running',
              'Breakdown',
              'Maintenance',
              'Restricted',
            ].includes(item?.status)
              ? item.status
              : 'Running',
            note: String(item?.note || '').trim(),
            critical: Boolean(item?.critical),
          }))
          .filter((item) => item.code)
      : [],

    createdAt: new Date().toISOString(),
    createdBy: req.context?.accountId || null,
  };

  await kvs.set(
    getHandoverKey(project.id, id),
    handover
  );

  return handover;
});

resolver.define('completeAction', async (req) => {
  const project = await assertProjectPermissions(
    req,
    PROJECT_PERMISSION_SETS.OPERATE
  );
  const id = String(req?.payload?.id || '').trim();
  const actionIndex = Number(req?.payload?.actionIndex);

  if (!id) {
    throw new Error('Handover id is required.');
  }

  if (!Number.isInteger(actionIndex) || actionIndex < 0) {
    throw new Error('Valid action index is required.');
  }

  const key = getHandoverKey(project.id, id);
  const current = await kvs.get(key);

  if (!current || current.projectId !== project.id) {
    throw new Error('Handover not found.');
  }

  const currentState = getHandoverState(current);

  // R1.10.1 accepted action mutation
if (
  ![
    HANDOVER_STATES.DRAFT,
    HANDOVER_STATES.ACCEPTED,
  ].includes(currentState)
) {
  throw new Error(
    'Only DRAFT or ACCEPTED handovers can complete outstanding actions.'
  );
}

  const actions = Array.isArray(current.outstandingActions)
    ? [...current.outstandingActions]
    : [];

  if (!actions[actionIndex]) {
    throw new Error('Outstanding action not found.');
  }

  const existingAction = actions[actionIndex];

  if (existingAction.status === 'Done') {
    return current;
  }

  actions[actionIndex] = {
    ...existingAction,
    actionId:
      existingAction.actionId ||
      `${current.id}:action:${actionIndex}`,
    originHandoverId:
      existingAction.originHandoverId || current.id,
    status: 'Done',
    completedAt: new Date().toISOString(),
    completedBy: req.context?.accountId || null,
  };

  const updated = {
    ...current,
    outstandingActions: actions,
    updatedAt: new Date().toISOString(),
  };

  await kvs.set(key, updated);

  return updated;
});

resolver.define('acceptHandover', async (req) => {
  const project = await assertProjectPermissions(
    req,
    PROJECT_PERMISSION_SETS.OPERATE
  );
  const id = String(req?.payload?.id || '').trim();

  if (!id) {
    throw new Error('Handover id is required.');
  }

  const key = getHandoverKey(project.id, id);
  const current = await kvs.get(key);

  if (!current || current.projectId !== project.id) {
    throw new Error('Handover not found.');
  }

  const currentState = getHandoverState(current);

  if (currentState === HANDOVER_STATES.ACCEPTED) {
    return current;
  }

  assertWorkflowTransition(
    currentState,
    HANDOVER_STATES.ACCEPTED
  );

  const now = new Date().toISOString();

  const updated = {
    ...current,
    state: HANDOVER_STATES.ACCEPTED,
    acceptedAt: now,
    acceptedBy: req.context?.accountId || null,
    updatedAt: now,
  };

  await kvs.set(key, updated);

  return updated;
});

resolver.define('submitHandover', async (req) => {
  const project = await assertProjectPermissions(
    req,
    PROJECT_PERMISSION_SETS.OPERATE
  );
  const id = String(req?.payload?.id || '').trim();

  if (!id) {
    throw new Error('Handover id is required.');
  }

  const key = getHandoverKey(project.id, id);
  const current = await kvs.get(key);

  if (!current || current.projectId !== project.id) {
    throw new Error('Handover not found.');
  }

  const currentState = getHandoverState(current);

  if (currentState === HANDOVER_STATES.AWAITING_ACCEPTANCE) {
    return current;
  }

  assertWorkflowTransition(
    currentState,
    HANDOVER_STATES.AWAITING_ACCEPTANCE
  );

  const now = new Date().toISOString();

  const updated = {
    ...current,
    state: HANDOVER_STATES.AWAITING_ACCEPTANCE,
    submittedAt: now,
    submittedBy: req.context?.accountId || null,
    updatedAt: now,
  };

  await kvs.set(key, updated);

  return updated;
});

const getAllProjectHandoverItems = async (
  projectId
) => {
  const items = [];
  let cursor = null;
  const seenCursors = new Set();

  while (true) {
    let query = kvs
      .query()
      .where(
        'key',
        WhereConditions.beginsWith(
          getHandoverPrefix(projectId)
        )
      )
      .limit(HANDOVER_QUERY_PAGE_SIZE);

    if (cursor) {
      query = query.cursor(cursor);
    }

    const page = await query.getMany();

    if (Array.isArray(page?.results)) {
      items.push(...page.results);
    }

    const nextCursor = page?.nextCursor;

    if (!nextCursor) {
      break;
    }

    if (seenCursors.has(nextCursor)) {
      throw new Error(
        'Handover pagination returned a repeated cursor.'
      );
    }

    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  return items;
};

resolver.define('getHandovers', async (req) => {
  const project = await assertProjectPermissions(
    req,
    PROJECT_PERMISSION_SETS.READ
  );

  const items =
    await getAllProjectHandoverItems(
      project.id
    );

  return items
    .map((item) => item?.value)
    .filter(
      (handover) =>
        handover &&
        handover.id &&
        handover.projectId === project.id
    )
    .sort((a, b) => {
      const timeDifference =
        getCreatedAtMs(b) - getCreatedAtMs(a);

      if (timeDifference !== 0) {
        return timeDifference;
      }

      return String(b.id).localeCompare(
        String(a.id)
      );
    });
});

export const handler = resolver.getDefinitions();



