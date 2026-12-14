import * as XLSX from 'xlsx';
import React, { useEffect, useState } from 'react';
import { view, invoke, objectStore, requestJira } from '@forge/bridge';

const createDefaultSettings = () => ({
  projectDisplayName: '',

  shiftLabels: {
    day: 'Day Shift',
    night: 'Night Shift',
  },

  productionStatusLabels: {
    normal: 'Normal',
    reduced: 'Reduced',
    stopped: 'Stopped',
    critical: 'Critical',
  },
});

function App() {
  const [context, setContext] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [handovers, setHandovers] = useState([]);
  const [filterSearch, setFilterSearch] = useState('');
  const [filterState, setFilterState] = useState('ALL');
  const [filterShift, setFilterShift] = useState('ALL');
  const [filterCriticalOnly, setFilterCriticalOnly] = useState(false);
  // R1.2 reporting date range filter
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');

  const [settings, setSettings] =
    useState(createDefaultSettings);

  const [
    settingsDraft,
    setSettingsDraft,
  ] = useState(createDefaultSettings);

  const [
    showSettings,
    setShowSettings,
  ] = useState(false);

  const [
    savingSettings,
    setSavingSettings,
  ] = useState(false);

  const [saving, setSaving] = useState(false);
  const [submittingId, setSubmittingId] = useState(null);
  const [acceptingId, setAcceptingId] = useState(null);
  const [completingActionKey, setCompletingActionKey] = useState(null);
  const [message, setMessage] = useState('');
  const [uploadingSafetyPhotoIndex, setUploadingSafetyPhotoIndex] = useState(null);
  const [photoViewer, setPhotoViewer] = useState(null);

  const SAFETY_PHOTO_MAX_COUNT = 3;
  const SAFETY_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
  const SAFETY_PHOTO_ALLOWED_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
  ];

    const getLocalDateInputValue = (value = new Date()) => {
    const date =
      value instanceof Date ? value : new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  };

  const getHandoverDateForDisplay = (handover) => {
    const stored = String(
      handover?.handoverDate || ''
    ).trim();

    if (/^\d{4}-\d{2}-\d{2}$/.test(stored)) {
      return stored;
    }

    return (
      getLocalDateInputValue(handover?.createdAt) || '—'
    );
  };

const parseHandoverDate = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
    String(value || '').trim()
  );

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
};

const formatHandoverDateInput = (value) => {
  const date = parseHandoverDate(value);

  if (!date) {
    return '';
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();

  return `${day}/${month}/${year}`;
};

const getHandoverMonthLabel = (value) =>
  value.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

const getHandoverCalendarDays = (monthDate) => {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const start = new Date(
    year,
    month,
    1 - firstDay.getDay()
  );

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);

    return {
      value: getLocalDateInputValue(date),
      day: date.getDate(),
      currentMonth: date.getMonth() === month,
    };
  });
};

const emptyForm = {
    shift: 'Day Shift',
    handoverDate: getLocalDateInputValue(),
    outgoingPerson: '',
    incomingPerson: '',
    productionStatus: 'Normal',
    productionNote: '',
    operationalNotes: '',
    outstandingActions: [],
    safetyConditions: [],
    equipment: [],
  };

  const [form, setForm] = useState(emptyForm);

  const [handoverCalendarOpen, setHandoverCalendarOpen] =
    useState(false);

  const [handoverCalendarMonth, setHandoverCalendarMonth] =
    useState(() => {
      const selected =
        parseHandoverDate(emptyForm.handoverDate) || new Date();

      return new Date(
        selected.getFullYear(),
        selected.getMonth(),
        1
      );
    });

  const getActionErrorMessage = (err, fallback) => {
    const detail = String(err?.message || '').trim();

    if (!detail || detail.length > 220) {
      return fallback;
    }

    return detail;
  };

  useEffect(() => {
    const initialise = async () => {
      try {
        setError(null);

        const [
          forgeContext,
          storedHandovers,
          storedSettings,
        ] = await Promise.all([
          view.getContext(),
          invoke('getHandovers'),
          invoke('getSettings'),
        ]);

        const nextSettings = {
          ...createDefaultSettings(),
          ...(storedSettings || {}),

          shiftLabels: {
            ...createDefaultSettings()
              .shiftLabels,
            ...(
              storedSettings?.shiftLabels ||
              {}
            ),
          },

          productionStatusLabels: {
            ...createDefaultSettings()
              .productionStatusLabels,
            ...(
              storedSettings
                ?.productionStatusLabels ||
              {}
            ),
          },
        };

        setContext(forgeContext);

        setHandovers(
          Array.isArray(storedHandovers)
            ? storedHandovers
            : []
        );

        setSettings(nextSettings);
        setSettingsDraft(nextSettings);
      } catch (err) {
        console.error(err);
        setError(
          'Unable to load ShiftBridge data. Check the connection and try again.'
        );
      }
    };

    initialise();
  }, [reloadKey]);

  const updateSettingsDraft = (
    section,
    key,
    value
  ) => {
    setSettingsDraft((current) => {
      if (!section) {
        return {
          ...current,
          [key]: value,
        };
      }

      return {
        ...current,

        [section]: {
          ...current[section],
          [key]: value,
        },
      };
    });
  };

  const handleSaveSettings = async () => {
    try {
      setSavingSettings(true);
      setMessage('');

      const saved = await invoke(
        'saveSettings',
        {
          settings: settingsDraft,
        }
      );

      const nextSettings = {
        ...createDefaultSettings(),
        ...(saved || {}),

        shiftLabels: {
          ...createDefaultSettings()
            .shiftLabels,
          ...(saved?.shiftLabels || {}),
        },

        productionStatusLabels: {
          ...createDefaultSettings()
            .productionStatusLabels,
          ...(
            saved
              ?.productionStatusLabels ||
            {}
          ),
        },
      };

      setSettings(nextSettings);
      setSettingsDraft(nextSettings);
      setShowSettings(false);

      setMessage(
        'Settings saved successfully.'
      );
    } catch (err) {
      console.error(err);

      setMessage(
        'Failed to save settings. Please try again.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCancelSettings = () => {
    setSettingsDraft(settings);
    setShowSettings(false);
    setMessage('');
  };

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const addEquipment = () => {
    setForm((current) => ({
      ...current,
      equipment: [
        ...(current.equipment || []),
        {
          code: '',
          status: 'Running',
          note: '',
          critical: false,
        },
      ],
    }));
  };

  const updateEquipment = (index, field, value) => {
    setForm((current) => ({
      ...current,
      equipment: (current.equipment || []).map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      ),
    }));
  };

  const removeEquipment = (index) => {
    setForm((current) => ({
      ...current,
      equipment: (current.equipment || []).filter(
        (_, itemIndex) => itemIndex !== index
      ),
    }));

    setMessage('');
  };

  const addSafetyCondition = () => {
    setForm((current) => ({
      ...current,
      safetyConditions: [
        ...(current.safetyConditions || []),
        {
          category: 'Ground / Surface',
          location: '',
          note: '',
          critical: false,
          photos: [],
        },
      ],
    }));
  };

  const updateSafetyCondition = (index, field, value) => {
    setForm((current) => ({
      ...current,
      safetyConditions: (current.safetyConditions || []).map(
        (item, itemIndex) =>
          itemIndex === index
            ? { ...item, [field]: value }
            : item
      ),
    }));
  };

  const getSafetyPhotoKeys = (condition) =>
    (Array.isArray(condition?.photos) ? condition.photos : [])
      .map((photo) => String(photo?.key || '').trim())
      .filter(Boolean);

  const deleteSafetyPhotoKeys = async (keys) => {
    const safeKeys = (Array.isArray(keys) ? keys : []).filter(Boolean);

    if (safeKeys.length === 0) {
      return;
    }

    await objectStore.delete({
      functionKey: 'safety-photo-delete',
      keys: safeKeys,
    });
  };

  const removeSafetyPhoto = async (conditionIndex, photoIndex) => {
    const condition = form.safetyConditions?.[conditionIndex];
    const photo = condition?.photos?.[photoIndex];

    if (!photo) {
      return;
    }

    try {
      if (photo.key) {
        await deleteSafetyPhotoKeys([photo.key]);
      }
    } catch (err) {
      console.error(err);
      setMessage('Photo reference removed, but Object Store cleanup failed.');
    }

    if (photo.previewUrl) {
      URL.revokeObjectURL(photo.previewUrl);
    }

    setForm((current) => ({
      ...current,
      safetyConditions: (current.safetyConditions || []).map(
        (item, itemIndex) =>
          itemIndex === conditionIndex
            ? {
                ...item,
                photos: (item.photos || []).filter(
                  (_, itemPhotoIndex) => itemPhotoIndex !== photoIndex
                ),
              }
            : item
      ),
    }));

    setMessage('');
  };

  const handleSafetyPhotoUpload = async (conditionIndex, event) => {
    const input = event.target;
    const files = Array.from(input.files || []);
    input.value = '';

    if (files.length === 0) {
      return;
    }

    const existingPhotos =
      form.safetyConditions?.[conditionIndex]?.photos || [];
    const remaining = SAFETY_PHOTO_MAX_COUNT - existingPhotos.length;

    if (remaining <= 0 || files.length > remaining) {
      setMessage(
        `Safety condition can contain a maximum of ${SAFETY_PHOTO_MAX_COUNT} photos.`
      );
      return;
    }

    const invalidType = files.find(
      (file) => !SAFETY_PHOTO_ALLOWED_TYPES.includes(file.type)
    );

    if (invalidType) {
      setMessage('Photo must be JPG, PNG, or WebP.');
      return;
    }

    const oversized = files.find(
      (file) => file.size > SAFETY_PHOTO_MAX_BYTES
    );

    if (oversized) {
      setMessage('Each safety photo must be 5 MB or smaller.');
      return;
    }

    try {
      setUploadingSafetyPhotoIndex(conditionIndex);
      setMessage('');

      const results = await objectStore.upload({
        functionKey: 'safety-photo-upload',
        objects: files,
      });

      const uploaded = results
        .map((result, fileIndex) => {
          if (!result?.success || !result?.key) {
            return null;
          }

          const file = files[fileIndex];

          return {
            key: result.key,
            name: String(file?.name || `Photo ${fileIndex + 1}`),
            mimeType: file?.type || 'application/octet-stream',
            size: Number(file?.size) || 0,
            uploadedAt: new Date().toISOString(),
            previewUrl: URL.createObjectURL(file),
          };
        })
        .filter(Boolean);

      if (uploaded.length === 0) {
        console.error(
          'SAFETY PHOTO UPLOAD RESULTS:',
          results
        );

        const failureDetails =
          (Array.isArray(results) ? results : [])
            .map((result, index) => {
              const parts = [
                `Photo ${index + 1}`,
                result?.status
                  ? `HTTP ${result.status}`
                  : '',
                String(result?.error || '').trim(),
                result?.key
                  ? `key=${result.key}`
                  : '',
              ].filter(Boolean);

              return parts.join(' - ');
            })
            .filter(Boolean)
            .join(' | ');

        throw new Error(
          failureDetails ||
          'Object Store returned no successful upload result.'
        );
      }

      setForm((current) => ({
        ...current,
        safetyConditions: (current.safetyConditions || []).map(
          (item, itemIndex) =>
            itemIndex === conditionIndex
              ? {
                  ...item,
                  photos: [
                    ...(item.photos || []),
                    ...uploaded,
                  ].slice(0, SAFETY_PHOTO_MAX_COUNT),
                }
              : item
        ),
      }));

      setMessage(
        `${uploaded.length} safety photo${uploaded.length === 1 ? '' : 's'} uploaded.`
      );
    } catch (err) {
      console.error(err);
      setMessage(
        `Safety photo upload failed: ${
          err?.message ||
          'Unknown Object Store error.'
        }`
      );
    } finally {
      setUploadingSafetyPhotoIndex(null);
    }
  };

  const handleViewSafetyPhoto = async (photo) => {
    if (!photo?.key) {
      return;
    }

    try {
      setMessage('');

      const results = await objectStore.download({
        functionKey: 'safety-photo-download',
        keys: [photo.key],
      });

      const result = results?.[0];

      if (!result?.success || !result?.blob) {
        throw new Error(result?.error || 'Photo download failed.');
      }

      const url = URL.createObjectURL(result.blob);

      setPhotoViewer((current) => {
        if (current?.url) {
          URL.revokeObjectURL(current.url);
        }

        return {
          url,
          name: photo.name || 'Safety photo',
        };
      });
    } catch (err) {
      console.error(err);
      setMessage('Failed to open safety photo. Please try again.');
    }
  };

  const closePhotoViewer = () => {
    setPhotoViewer((current) => {
      if (current?.url) {
        URL.revokeObjectURL(current.url);
      }

      return null;
    });
  };

  const removeSafetyCondition = async (index) => {
    const condition = form.safetyConditions?.[index];
    const keys = getSafetyPhotoKeys(condition);

    try {
      await deleteSafetyPhotoKeys(keys);
    } catch (err) {
      console.error(err);
    }

    (condition?.photos || []).forEach((photo) => {
      if (photo?.previewUrl) {
        URL.revokeObjectURL(photo.previewUrl);
      }
    });

    setForm((current) => ({
      ...current,
      safetyConditions: (current.safetyConditions || []).filter(
        (_, itemIndex) => itemIndex !== index
      ),
    }));

    setMessage('');
  };

  const addOutstandingAction = () => {
    setForm((current) => ({
      ...current,
      outstandingActions: [
        ...(current.outstandingActions || []),
        {
          title: '',
          description: '',
          owner: '',
          status: 'Open',
          critical: false,
        },
      ],
    }));
  };

  const updateOutstandingAction = (index, field, value) => {
    setForm((current) => ({
      ...current,
      outstandingActions: (current.outstandingActions || []).map(
        (item, itemIndex) =>
          itemIndex === index
            ? { ...item, [field]: value }
            : item
      ),
    }));
  };

  const removeOutstandingAction = (index) => {
    setForm((current) => ({
      ...current,
      outstandingActions: (current.outstandingActions || []).filter(
        (_, itemIndex) => itemIndex !== index
      ),
    }));

    setMessage('');
  };

  const handleCarryoverActions = () => {
    const source = handovers[0];

    if (
      !source ||
      source.state !== 'ACCEPTED' ||
      !Array.isArray(source.outstandingActions) ||
      !source.outstandingActions.some(
        (action) => action.status !== 'Done'
      )
    ) {
      setMessage(
        'No unresolved actions found in an accepted handover.'
      );
      return;
    }

    const unresolved = source.outstandingActions
      .map((action, index) => ({ action, index }))
      .filter(({ action }) => action.status !== 'Done');

    setForm((current) => {
      const existing = current.outstandingActions || [];

      const carried = unresolved
        .map(({ action, index }) => ({
          ...action,
          actionId:
            action.actionId ||
            `${source.id}:action:${index}`,
          originHandoverId:
            action.originHandoverId || source.id,
          sourceHandoverId: source.id,
          ageInShifts:
            Math.max(
              0,
              Number(action.ageInShifts) || 0
            ) + 1,
          carriedOver: true,
        }))
        .filter(
          (candidate) =>
            !existing.some(
              (item) =>
                item.actionId === candidate.actionId
            )
        );

      return {
        ...current,
        outstandingActions: [
          ...existing,
          ...carried,
        ],
      };
    });

    setMessage(
      `Open actions carried forward from ${
        source.shift || 'previous shift'
      }.`
    );
  };

  const cleanupDraftSafetyPhotos = async () => {
    const conditions = form.safetyConditions || [];
    const keys = conditions.flatMap(getSafetyPhotoKeys);

    conditions.forEach((condition) => {
      (condition.photos || []).forEach((photo) => {
        if (photo?.previewUrl) {
          URL.revokeObjectURL(photo.previewUrl);
        }
      });
    });

    try {
      await deleteSafetyPhotoKeys(keys);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCancel = async () => {
    await cleanupDraftSafetyPhotos();
    setForm(emptyForm);
    setShowForm(false);
    setMessage('');
  };

  const validateHandoverForm = () => {
    const errors = [];

    const handoverDate = String(
      form.handoverDate || ''
    ).trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(handoverDate)) {
      errors.push('Handover Date is required.');
    }

    const outgoing = String(
      form.outgoingPerson || ''
    ).trim();

    const incoming = String(
      form.incomingPerson || ''
    ).trim();

    if (!outgoing) {
      errors.push('Outgoing Person is required.');
    }

    if (!incoming) {
      errors.push('Incoming Person is required.');
    }

    if (
      outgoing &&
      incoming &&
      outgoing.toLowerCase() === incoming.toLowerCase()
    ) {
      errors.push(
        'Outgoing Person and Incoming Person must be different.'
      );
    }

    (form.outstandingActions || []).forEach(
      (action, index) => {
        if (!String(action?.title || '').trim()) {
          errors.push(
            `Action ${index + 1} needs a title.`
          );
        }
      }
    );

    (form.safetyConditions || []).forEach(
      (condition, index) => {
        if (
          !String(condition?.location || '').trim() &&
          !String(condition?.note || '').trim()
        ) {
          errors.push(
            `Safety condition ${index + 1} needs a location or note.`
          );
        }
      }
    );

    (form.equipment || []).forEach(
      (equipment, index) => {
        if (!String(equipment?.code || '').trim()) {
          errors.push(
            `Equipment ${index + 1} needs an equipment code.`
          );
        }
      }
    );

    return errors;
  };

  const normaliseHandoverForm = () => ({
    ...form,
    handoverDate: String(
      form.handoverDate || ''
    ).trim(),

    outgoingPerson: String(
      form.outgoingPerson || ''
    ).trim(),

    incomingPerson: String(
      form.incomingPerson || ''
    ).trim(),

    productionNote: String(
      form.productionNote || ''
    ).trim(),

    operationalNotes: String(
      form.operationalNotes || ''
    ).trim(),

    outstandingActions:
      (form.outstandingActions || []).map(
        (action) => ({
          ...action,
          title: String(
            action?.title || ''
          ).trim(),
          description: String(
            action?.description || ''
          ).trim(),
          owner: String(
            action?.owner || ''
          ).trim(),
        })
      ),

    safetyConditions:
      (form.safetyConditions || []).map(
        (condition) => ({
          ...condition,
          location: String(
            condition?.location || ''
          ).trim(),
          note: String(
            condition?.note || ''
          ).trim(),
        })
      ),

    equipment:
      (form.equipment || []).map(
        (equipment) => ({
          ...equipment,
          code: String(
            equipment?.code || ''
          ).trim(),
          note: String(
            equipment?.note || ''
          ).trim(),
        })
      ),
  });

  const handleSave = async (event) => {
    event.preventDefault();

    if (uploadingSafetyPhotoIndex !== null) {
      setMessage('Uploading safety photo. Please wait before saving.');
      return;
    }

    const validationErrors =
      validateHandoverForm();

    if (validationErrors.length > 0) {
      setMessage(
        `Invalid handover: ${validationErrors.join(' ')}`
      );
      return;
    }

    const cleanForm = normaliseHandoverForm();

    try {
      setSaving(true);
      setMessage('');

      const savedHandover = await invoke('saveHandover', {
        handover: cleanForm,
      });

      setHandovers((current) => [
        savedHandover,
        ...current.filter((item) => item.id !== savedHandover.id),
      ]);

      setForm(emptyForm);
      setShowForm(false);
      setMessage('Handover saved successfully.');
    } catch (err) {
      console.error(err);
      setMessage(
        getActionErrorMessage(
          err,
          'Failed to save handover. Please try again.'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteAction = async (handover, actionIndex) => {
    const actionKey = handover.id + ':' + actionIndex;

    try {
      setCompletingActionKey(actionKey);
      setMessage('');

      const updatedHandover = await invoke('completeAction', {
        id: handover.id,
        actionIndex,
      });

      setHandovers((current) =>
        current.map((item) =>
          item.id === updatedHandover.id
            ? updatedHandover
            : item
        )
      );

      setMessage('Action marked Done.');
    } catch (err) {
      console.error(err);
      setMessage(
        getActionErrorMessage(
          err,
          'Failed to complete action. Please try again.'
        )
      );
    } finally {
      setCompletingActionKey(null);
    }
  };

  const handleAcceptHandover = async (handover) => {
    try {
      setAcceptingId(handover.id);
      setMessage('');

      const updatedHandover = await invoke('acceptHandover', {
        id: handover.id,
      });

      setHandovers((current) =>
        current.map((item) =>
          item.id === updatedHandover.id ? updatedHandover : item
        )
      );

      setMessage('Handover accepted successfully.');
    } catch (err) {
      console.error(err);
      setMessage(
        getActionErrorMessage(
          err,
          'Failed to accept handover. Please try again.'
        )
      );
    } finally {
      setAcceptingId(null);
    }
  };

  const handleSubmitHandover = async (handover) => {
    try {
      setSubmittingId(handover.id);
      setMessage('');

      const updatedHandover = await invoke('submitHandover', {
        id: handover.id,
      });

      setHandovers((current) =>
        current.map((item) =>
          item.id === updatedHandover.id ? updatedHandover : item
        )
      );

      setMessage('Handover submitted for acceptance.');
    } catch (err) {
      console.error(err);
      setMessage(
        getActionErrorMessage(
          err,
          'Failed to submit handover. Please try again.'
        )
      );
    } finally {
      setSubmittingId(null);
    }
  };

  if (error) {
    return (
      <div
        style={{
          padding: '28px',
          maxWidth: '720px',
          margin: '0 auto',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          color: '#172B4D',
        }}
      >
        <h1>ShiftBridge</h1>

        <div
          style={{
            padding: '16px',
            border: '1px solid #FFD2CC',
            borderRadius: '8px',
            background: '#FFF4F2',
            color: '#AE2A19',
            marginBottom: '16px',
          }}
        >
          <strong>Unable to load workspace</strong>
          <div style={{ marginTop: '6px' }}>
            {error}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setContext(null);
            setReloadKey((value) => value + 1);
          }}
          style={{
            padding: '10px 16px',
            border: 'none',
            borderRadius: '6px',
            background: '#0C66E4',
            color: '#FFFFFF',
            fontWeight: '600',
            cursor: 'pointer',
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  if (!context) {
    return (
      <div style={{ padding: 24 }}>
        <h1>ShiftBridge</h1>
        <p>Loading workspace...</p>
      </div>
    );
  }

  const actorLabel = (accountId) => {
    if (!accountId) {
      return 'Unknown';
    }

    if (context?.accountId === accountId) {
      return 'You';
    }

    const value = String(accountId);

    return `Atlassian user (...${value.slice(-8)})`;
  };
  // R1.1B identity + photo metadata
  const resolveActorDisplayName = async (accountId) => {
    const safeAccountId = String(accountId || '').trim();
    if (!safeAccountId) return '';
    try {
      const response = await requestJira('/rest/api/3/user?accountId=' + encodeURIComponent(safeAccountId));
      if (response?.ok) {
        const data = await response.json();
        const displayName = String(data?.displayName || '').trim();
        if (displayName) return displayName;
      }
    } catch (error) {
      console.warn('ShiftBridge: unable to resolve Jira display name for export.', error);
    }
    return actorLabel(safeAccountId);
  };


  const project =
    context.extension?.project;

  const latest = handovers[0];

  const shiftLabel = (value) => {
    if (value === 'Night Shift') {
      return (
        settings.shiftLabels?.night ||
        'Night Shift'
      );
    }

    return (
      settings.shiftLabels?.day ||
      'Day Shift'
    );
  };

  const productionStatusLabel = (
    value
  ) => {
    const labels =
      settings.productionStatusLabels ||
      {};

    const byValue = {
      Normal:
        labels.normal || 'Normal',

      Reduced:
        labels.reduced || 'Reduced',

      Stopped:
        labels.stopped || 'Stopped',

      Critical:
        labels.critical || 'Critical',
    };

    return (
      byValue[value] ||
      value ||
      'Normal'
    );
  };

  const projectDisplayName =
    settings.projectDisplayName ||
    project?.key ||
    'Unknown';

  const carryoverSource =
    latest &&
    latest.state === 'ACCEPTED' &&
    Array.isArray(latest.outstandingActions) &&
    latest.outstandingActions.some(
      (action) => action.status !== 'Done'
    )
      ? latest
      : null;

  const carryoverCount = carryoverSource
    ? carryoverSource.outstandingActions.filter(
        (action) => action.status !== 'Done'
      ).length
    : 0;

  const openItems = handovers.reduce((total, item) => {
    if (Array.isArray(item.outstandingActions)) {
      return (
        total +
        item.outstandingActions.filter(
          (action) => action.status !== 'Done'
        ).length
      );
    }

    return total + (item.outstandingItems?.trim() ? 1 : 0);
  }, 0);

  const handoverHasCritical = (handover) => {
    const criticalAction =
      Array.isArray(handover?.outstandingActions) &&
      handover.outstandingActions.some(
        (action) => Boolean(action?.critical)
      );

    const criticalSafety =
      Array.isArray(handover?.safetyConditions) &&
      handover.safetyConditions.some(
        (condition) => Boolean(condition?.critical)
      );

    const criticalEquipment =
      Array.isArray(handover?.equipment) &&
      handover.equipment.some(
        (equipment) => Boolean(equipment?.critical)
      );

    const legacyCritical = Boolean(
      String(handover?.criticalAlerts || '').trim()
    );

    return (
      criticalAction ||
      criticalSafety ||
      criticalEquipment ||
      legacyCritical
    );
  };

  /*
   * Dashboard and Critical-only filter deliberately share
   * one definition of a critical handover.
   *
   * This prevents the dashboard count and filter result
   * from drifting apart.
   */
  const criticalAlerts = handovers.filter(
    (handover) => handoverHasCritical(handover)
  ).length;

  const equipmentIssues = handovers.reduce((total, item) => {
    if (Array.isArray(item.equipment)) {
      return (
        total +
        item.equipment.filter(
          (equipment) =>
            equipment.status !== 'Running' ||
            equipment.critical
        ).length
      );
    }

    return total + (item.equipmentIssues?.trim() ? 1 : 0);
  }, 0);

  const handoverSearchText = (handover) =>
    [
      handover?.shift,
      shiftLabel(handover?.shift),
      handover?.state || 'DRAFT',
      handover?.outgoingPerson,
      handover?.incomingPerson,
      handover?.productionStatus,
      productionStatusLabel(
        handover?.productionStatus
      ),
      handover?.productionNote,
      handover?.operationalNotes,
      handover?.outstandingItems,
      handover?.criticalAlerts,
      handover?.equipmentIssues,

      ...(Array.isArray(handover?.outstandingActions)
        ? handover.outstandingActions.flatMap((action) => [
            action?.title,
            action?.description,
            action?.owner,
            action?.status,
          ])
        : []),

      ...(Array.isArray(handover?.safetyConditions)
        ? handover.safetyConditions.flatMap((condition) => [
            condition?.category,
            condition?.location,
            condition?.note,
          ])
        : []),

      ...(Array.isArray(handover?.equipment)
        ? handover.equipment.flatMap((equipment) => [
            equipment?.code,
            equipment?.status,
            equipment?.note,
          ])
        : []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

  const normalizedSearch =
    filterSearch.trim().toLowerCase();

  const matchesSearchQuery = (handover) => {
    if (!normalizedSearch) {
      return true;
    }

    const searchableTokens =
      handoverSearchText(handover)
        .split(/[^a-z0-9]+/)
        .filter(Boolean);

    const queryTerms =
      normalizedSearch
        .split(/[^a-z0-9]+/)
        .filter(Boolean);

    return queryTerms.every(
      (term) =>
        searchableTokens.includes(term)
    );
  };

  const handoverFilterDate = (handover) => {
    const rawDate = String(handover?.handoverDate || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return rawDate;
    const created = handover?.createdAt ? new Date(handover.createdAt) : null;
    if (!created || Number.isNaN(created.getTime())) return '';
    const year = String(created.getFullYear());
    const month = String(created.getMonth() + 1).padStart(2, '0');
    const day = String(created.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  };

  const formatReportingFilterDate = (value) => {
    const rawDate = String(value || '').trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawDate);
    if (!match) return rawDate || 'All dates';
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };
  const filteredHandovers =
    handovers.filter((handover) => {
      const state =
        handover?.state || 'DRAFT';

      const matchesState =
        filterState === 'ALL' ||
        state === filterState;

      const matchesShift =
        filterShift === 'ALL' ||
        handover?.shift === filterShift;

      const matchesCritical =
        !filterCriticalOnly ||
        handoverHasCritical(handover);

      const matchesSearch =
        matchesSearchQuery(handover);
      const reportingDate = handoverFilterDate(handover);
      const matchesDateFrom =
        !filterDateFrom ||
        Boolean(reportingDate && reportingDate >= filterDateFrom);
      const matchesDateTo =
        !filterDateTo ||
        Boolean(reportingDate && reportingDate <= filterDateTo);
      const matchesDateRange =
        matchesDateFrom && matchesDateTo;

      return (
        matchesState &&
        matchesShift &&
        matchesCritical &&
        matchesSearch &&
        matchesDateRange
      );
    });

    const exportSafeText = (value) => {
    if (value === null || value === undefined) {
      return '';
    }

    if (typeof value === 'boolean') {
      return value ? 'Yes' : 'No';
    }

    return String(value);
  };

  const countExportPhotos = (handover) =>
    (Array.isArray(handover?.safetyConditions)
      ? handover.safetyConditions
      : []
    ).reduce(
      (total, condition) =>
        total +
        (Array.isArray(condition?.photos)
          ? condition.photos.length
          : 0),
      0
    );

  const createExcelSheet = (rows, headers, widthMap = {}) => {
    const worksheet = rows.length
      ? XLSX.utils.json_to_sheet(rows, { header: headers })
      : XLSX.utils.aoa_to_sheet([headers]);

    worksheet['!cols'] = headers.map((header) => ({
      wch: widthMap[header] ||
        Math.min(
          Math.max(String(header).length + 2, 12),
          40
        ),
    }));

    if (headers.length > 0) {
      worksheet['!autofilter'] = {
        ref: `A1:${XLSX.utils.encode_col(headers.length - 1)}${Math.max(rows.length + 1, 1)}`,
      };
    }

    return worksheet;
  };

  const handleExportExcel = async () => {
  try {
    setMessage('');

    const selectedHandovers = Array.isArray(filteredHandovers)
      ? filteredHandovers
      : [];

    const exportDayShiftLabel = shiftLabel('Day Shift');
    const exportNightShiftLabel = shiftLabel('Night Shift');
    const exportActorIds = Array.from(
      new Set(
        selectedHandovers
          .flatMap((handover) => [
            handover?.createdBy,
            handover?.submittedBy,
            handover?.acceptedBy,
        ...(Array.isArray(handover?.outstandingActions)
          ? handover.outstandingActions.map((action) => action?.completedBy)
          : []),
          ])
          .map((value) => String(value || '').trim())
          .filter(Boolean)
      )
    );
    const exportActorNames = new Map();
    await Promise.all(
      exportActorIds.map(async (accountId) => {
        exportActorNames.set(accountId, await resolveActorDisplayName(accountId));
      })
    );
    const exportActorLabel = (accountId) => {
      const safeAccountId = String(accountId || '').trim();
      if (!safeAccountId) return '';
      return exportActorNames.get(safeAccountId) || actorLabel(safeAccountId);
    };


    const allHandovers = Array.isArray(handovers)
      ? handovers
      : [];

    const handoverById = new Map(
      allHandovers
        .filter((handover) => handover?.id)
        .map((handover) => [
          String(handover.id),
          handover,
        ])
    );

    const parseDateOnly = (value) => {
      const text = String(value || '').trim();

      const match = text.match(
        /^(\d{4})-(\d{2})-(\d{2})$/
      );

      if (!match) {
        return null;
      }

      const [, year, month, day] = match;

      return new Date(
        Date.UTC(
          Number(year),
          Number(month) - 1,
          Number(day)
        )
      );
    };

    const formatHandoverDate = (value) => {
      const parsed = parseDateOnly(value);

      if (!parsed) {
        return String(value || '').trim();
      }

      return parsed.toLocaleDateString(
        'en-GB',
        {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        }
      );
    };

    const formatLocalDateTime = (value) => {
      if (!value) {
        return '';
      }

      const parsed = new Date(value);

      if (Number.isNaN(parsed.getTime())) {
        return String(value || '').trim();
      }

      return parsed.toLocaleString();
    };

    const getRawUtcTimestamp = (value) => {
      if (!value) {
        return '';
      }

      const parsed = new Date(value);

      if (Number.isNaN(parsed.getTime())) {
        return String(value || '').trim();
      }

      return parsed.toISOString();
    };

    const getReferenceCode = (handover) => {
      const dateText = String(
        handover?.handoverDate || ''
      ).trim();

      const compactDate =
        /^\d{4}-\d{2}-\d{2}$/.test(dateText)
          ? dateText.replace(/-/g, '')
          : 'UNKNOWN';

      const created = new Date(
        handover?.createdAt || ''
      );

      const timePart =
        Number.isNaN(created.getTime())
          ? '000000'
          : [
              String(created.getHours()).padStart(2, '0'),
              String(created.getMinutes()).padStart(2, '0'),
              String(created.getSeconds()).padStart(2, '0'),
            ].join('');

      return `SB-${compactDate}-${timePart}`;
    };

    const getHandoverReferenceBase = (handover) => {
      if (!handover) {
        return '';
      }

      const outgoing = String(
        handover?.outgoingPerson || ''
      ).trim() || '-';

      const incoming = String(
        handover?.incomingPerson || ''
      ).trim() || '-';

      const shift = shiftLabel(
        handover?.shift || 'Day Shift'
      );

      return (
        `${getReferenceCode(handover)} | ` +
        `${shift} | ` +
        `${outgoing} -> ${incoming}`
      );
    };
    // R1.1A.1 legacy reference fallback + ASCII arrow normalization
    const getHandoverReference = (handover) => {
      const rawReference = String(getHandoverReferenceBase(handover) || '');
      const mojibakeArrow = String.fromCodePoint(0x00e2, 0x2020, 0x2019);
      const asciiReference = rawReference
        .split(mojibakeArrow).join('->')
        .replace(/\u2192/g, '->');
      if (!asciiReference.includes('SB-UNKNOWN-')) return asciiReference;
      const created = handover?.createdAt ? new Date(handover.createdAt) : null;
      if (!created || Number.isNaN(created.getTime())) return asciiReference;
      const year = String(created.getFullYear());
      const month = String(created.getMonth() + 1).padStart(2, '0');
      const day = String(created.getDate()).padStart(2, '0');
      return asciiReference.replace('SB-UNKNOWN-', 'SB-' + year + month + day + '-');
    };


    const getLinkedHandoverReference = (id) => {
      const value = String(id || '').trim();

      if (!value) {
        return '';
      }

      const linked = handoverById.get(value);

      if (!linked) {
        return 'Previous handover';
      }

      return getHandoverReference(linked);
    };

    const getAuditDisplayName = (
      handover,
      field
    ) => {
      const candidates = [
        handover?.[`${field}DisplayName`],
        handover?.[`${field}Name`],
        handover?.[`${field}UserName`],
      ];

      const found = candidates.find(
        (item) => String(item || '').trim()
      );

      return found
        ? String(found).trim()
        : '';
    };

    const yesNo = (value) =>
      value ? 'Yes' : 'No';

    const getState = (handover) =>
      String(
        handover?.state || 'DRAFT'
      ).trim();

    const getPhotoCount = (handover) =>
      (Array.isArray(handover?.safetyConditions)
        ? handover.safetyConditions
        : []
      ).reduce(
        (total, condition) =>
          total +
          (
            Array.isArray(condition?.photos)
              ? condition.photos.length
              : 0
          ),
        0
      );

    const tableSheet = (
      headers,
      rows,
      widths = []
    ) => {
      const sheet = XLSX.utils.aoa_to_sheet([
        headers,
        ...rows,
      ]);

      if (headers.length > 0) {
        sheet['!autofilter'] = {
          ref: XLSX.utils.encode_range({
            s: { r: 0, c: 0 },
            e: {
              r: Math.max(rows.length, 0),
              c: headers.length - 1,
            },
          }),
        };
      }

      if (widths.length > 0) {
        sheet['!cols'] = widths.map(
          (width) => ({ wch: width })
        );
      }

      return sheet;
    };

    /*
     * ------------------------------------------------------
     * HANDOVER ROWS
     * ------------------------------------------------------
     */

    const handoverRows =
      selectedHandovers.map((handover) => [
        getHandoverReference(handover),

        formatHandoverDate(
          handover?.handoverDate
        ),

        formatLocalDateTime(
          handover?.createdAt
        ),

        formatLocalDateTime(
          handover?.updatedAt
        ),

        shiftLabel(
          handover?.shift || 'Day Shift'
        ),

        getState(handover),

        String(
          handover?.outgoingPerson || ''
        ).trim(),

        String(
          handover?.incomingPerson || ''
        ).trim(),

        productionStatusLabel(
          handover?.productionStatus || 'Normal'
        ),

        String(
          handover?.productionNote || ''
        ).trim(),

        String(
          handover?.operationalNotes || ''
        ).trim(),

        yesNo(
          (Array.isArray(
            handover?.outstandingActions
          )
            ? handover.outstandingActions
            : []
          ).some((item) => item?.critical) ||

          (Array.isArray(
            handover?.safetyConditions
          )
            ? handover.safetyConditions
            : []
          ).some((item) => item?.critical) ||

          (Array.isArray(
            handover?.equipment
          )
            ? handover.equipment
            : []
          ).some((item) => item?.critical)
        ),

        Array.isArray(
          handover?.outstandingActions
        )
          ? handover.outstandingActions.length
          : 0,

        Array.isArray(
          handover?.safetyConditions
        )
          ? handover.safetyConditions.length
          : 0,

        Array.isArray(
          handover?.equipment
        )
          ? handover.equipment.length
          : 0,

        getPhotoCount(handover),

        getAuditDisplayName(
          handover,
          'createdBy'
        ),

        getAuditDisplayName(
          handover,
          'submittedBy'
        ),

        getAuditDisplayName(
          handover,
          'acceptedBy'
        ),

        String(
          handover?.id || ''
        ).trim(),

        getRawUtcTimestamp(
          handover?.createdAt
        ),

        getRawUtcTimestamp(
          handover?.updatedAt
        ),

        String(
          handover?.createdBy || ''
        ).trim(),

        String(
          handover?.submittedBy || ''
        ).trim(),

        String(
          handover?.acceptedBy || ''
        ).trim(),
      ]);
    // R1.1B readable actor columns; raw Account IDs remain in audit columns 23-25.
    handoverRows.forEach((row, rowIndex) => {
      const handover = selectedHandovers[rowIndex];
      row[16] = exportActorLabel(handover?.createdBy);
      row[17] = exportActorLabel(handover?.submittedBy);
      row[18] = exportActorLabel(handover?.acceptedBy);
    });


    /*
     * ------------------------------------------------------
     * OUTSTANDING ACTIONS
     * ------------------------------------------------------
     */

    const actionRows = [];

    selectedHandovers.forEach((handover) => {
      const actions = Array.isArray(
        handover?.outstandingActions
      )
        ? handover.outstandingActions
        : [];

      actions.forEach((action, index) => {
        actionRows.push([
          getHandoverReference(handover),

          formatHandoverDate(
            handover?.handoverDate
          ),

          formatLocalDateTime(
            handover?.createdAt
          ),

          shiftLabel(
            handover?.shift || 'Day Shift'
          ),

          getState(handover),

          String(
            handover?.outgoingPerson || ''
          ).trim(),

          String(
            handover?.incomingPerson || ''
          ).trim(),

          index + 1,

          String(
            action?.title || ''
          ).trim(),

          String(
            action?.description || ''
          ).trim(),

          String(
            action?.owner || ''
          ).trim(),

          String(
            action?.status || 'Open'
          ).trim(),

          yesNo(action?.critical),

          yesNo(action?.carriedOver),

          Math.max(
            0,
            Number(action?.ageInShifts) || 0
          ),

          getLinkedHandoverReference(
            action?.originHandoverId
          ),

          getLinkedHandoverReference(
            action?.sourceHandoverId
          ),

          String(
            action?.actionId ||
            action?.id ||
            ''
          ).trim(),

          String(
            action?.originHandoverId || ''
          ).trim(),

          String(
            action?.sourceHandoverId || ''
          ).trim(),

          String(
            handover?.id || ''
          ).trim(),
        ]);
      });
    });

    // R1.11 completion audit columns + duplicate photo generator removal
    let r111ActionRowIndex = 0;

    selectedHandovers.forEach((handover) => {
      const actions = Array.isArray(
        handover?.outstandingActions
      )
        ? handover.outstandingActions
        : [];

      actions.forEach((action) => {
        const row =
          actionRows[r111ActionRowIndex];

        if (row) {
          const isDone =
            String(
              action?.status || ''
            ).trim() === 'Done';

          const completedDateTime =
            isDone && action?.completedAt
              ? formatLocalDateTime(
                  action.completedAt
                )
              : '';

          const completedBy =
            isDone && action?.completedBy
              ? exportActorLabel(
                  action.completedBy
                )
              : '';

          row.splice(
            12,
            0,
            completedDateTime,
            completedBy
          );
        }

        r111ActionRowIndex += 1;
      });
    });


    /*
     * ------------------------------------------------------
     * SAFETY CONDITIONS
     * ------------------------------------------------------
     */

    const safetyRows = [];

    selectedHandovers.forEach((handover) => {
      const conditions = Array.isArray(
        handover?.safetyConditions
      )
        ? handover.safetyConditions
        : [];

      conditions.forEach(
        (condition, index) => {
          safetyRows.push([
            getHandoverReference(handover),

            formatHandoverDate(
              handover?.handoverDate
            ),

            formatLocalDateTime(
              handover?.createdAt
            ),

            shiftLabel(
              handover?.shift || 'Day Shift'
            ),

            getState(handover),

            String(
              handover?.outgoingPerson || ''
            ).trim(),

            String(
              handover?.incomingPerson || ''
            ).trim(),

            index + 1,

            String(
              condition?.category || ''
            ).trim(),

            String(
              condition?.location || ''
            ).trim(),

            String(
              condition?.note || ''
            ).trim(),

            yesNo(condition?.critical),

            Array.isArray(condition?.photos)
              ? condition.photos.length
              : 0,

            String(
              handover?.id || ''
            ).trim(),
          ]);
        }
      );
    });

    /*
     * ------------------------------------------------------
     * EQUIPMENT
     * ------------------------------------------------------
     */

    const equipmentRows = [];

    selectedHandovers.forEach((handover) => {
      const equipment = Array.isArray(
        handover?.equipment
      )
        ? handover.equipment
        : [];

      equipment.forEach((item, index) => {
        equipmentRows.push([
          getHandoverReference(handover),

          formatHandoverDate(
            handover?.handoverDate
          ),

          formatLocalDateTime(
            handover?.createdAt
          ),

          shiftLabel(
            handover?.shift || 'Day Shift'
          ),

          getState(handover),

          String(
            handover?.outgoingPerson || ''
          ).trim(),

          String(
            handover?.incomingPerson || ''
          ).trim(),

          index + 1,

          String(
            item?.code || ''
          ).trim(),

          String(
            item?.status || ''
          ).trim(),

          String(
            item?.note || ''
          ).trim(),

          yesNo(item?.critical),

          String(
            handover?.id || ''
          ).trim(),
        ]);
      });
    });

    /*
     * ------------------------------------------------------
     * PHOTO EVIDENCE METADATA
     * ------------------------------------------------------
     */

    const photoRows = selectedHandovers.flatMap((handover) => {
      const conditions = Array.isArray(handover?.safetyConditions)
        ? handover.safetyConditions
        : [];
      return conditions.flatMap((condition, conditionIndex) => {
        const photos = Array.isArray(condition?.photos) ? condition.photos : [];
        return photos.map((photo, photoIndex) => [
          getHandoverReference(handover),
          formatHandoverDate(handover?.handoverDate),
          formatLocalDateTime(handover?.createdAt),
          shiftLabel(handover?.shift || 'Day Shift'),
          getState(handover),
          String(handover?.outgoingPerson || '').trim(),
          String(handover?.incomingPerson || '').trim(),
          conditionIndex + 1,
          photoIndex + 1,
          String(condition?.category || '').trim(),
          String(condition?.location || '').trim(),
          String(condition?.note || '').trim(),
          condition?.critical ? 'Yes' : 'No',
          String(photo?.name || '').trim(),
          String(photo?.mimeType || '').trim(),
          Math.round(((Number(photo?.size) || 0) / 1024) * 10) / 10,
          formatLocalDateTime(photo?.uploadedAt),
          'Available in ShiftBridge',
          String(photo?.key || '').trim(),
          String(handover?.id || '').trim(),
        ]);
      });
    });

    
    // R1.11: duplicate photoRows.push generator removed; primary flatMap is canonical.


    /*
     * ------------------------------------------------------
     * SUMMARY
     * ------------------------------------------------------
     */

        const criticalHandovers = selectedHandovers.filter((handover) =>
      handoverHasCritical(handover)
    ).length;

    const exportedAt = new Date();

    const summaryRows = [
      [
        'Exported At',
        exportedAt.toLocaleString(),
      ],
      [
        'Export Scope',
        'Current active filters',
      ],
      [
        'Search Filter',
        String(filterSearch || '').trim() ||
          'All',
      ],
      [
        'State Filter',
        filterState === 'ALL'
          ? 'All states'
          : filterState,
      ],
      [
        'Shift Filter',
        filterShift === 'ALL'
          ? 'All shifts'
          : shiftLabel(filterShift),
      ],
      ['From Date', formatReportingFilterDate(filterDateFrom)],
      ['To Date', formatReportingFilterDate(filterDateTo)],
      [
        'Critical Only',
        filterCriticalOnly
          ? 'Yes'
          : 'No',
      ],
      [
        'Exported Handovers',
        selectedHandovers.length,
      ],
      [
        'Outstanding Actions',
        actionRows.length,
      ],
      [
        'Safety Conditions',
        safetyRows.length,
      ],
      [
        'Equipment Records',
        equipmentRows.length,
      ],
      [
        'Photo Evidence Records',
        photoRows.length,
      ],
      [
        'Critical Handovers',
        criticalHandovers,
      ],
    ];

    /*
     * ------------------------------------------------------
     * WORKBOOK
     * ------------------------------------------------------
     */

    const workbook =
      XLSX.utils.book_new();

    const summarySheet =
      tableSheet(
        [
          'Summary Item',
          'Result',
        ],
        summaryRows,
        [28, 36]
      );

    const handoverSheet =
      tableSheet(
        [
          'Handover Reference',
          'Handover Date',
          'Created Date & Time',
          'Last Updated',
          'Shift',
          'Workflow State',
          'Outgoing Person',
          'Incoming Person',
          'Production / Operating Status',
          'Production Note',
          'Operational Notes',
          'Critical Handover',
          'Outstanding Action Count',
          'Safety Condition Count',
          'Equipment Count',
          'Photo Count',
          'Created By',
          'Submitted By',
          'Accepted By',
          'Internal Handover ID',
          'Internal Created Timestamp (UTC)',
          'Internal Updated Timestamp (UTC)',
          'Created By Account ID',
          'Submitted By Account ID',
          'Accepted By Account ID',
        ],
        handoverRows,
        [
          38, 15, 23, 23, 14,
          18, 20, 20, 25, 30,
          40, 17, 22, 21, 18,
          14, 20, 20, 20, 28,
          30, 30, 28, 28, 28,
        ]
      );

    const actionsSheet =
      tableSheet(
        [
          'Handover Reference',
          'Handover Date',
          'Created Date & Time',
          'Shift',
          'Workflow State',
          'Outgoing Person',
          'Incoming Person',
          'Action #',
          'Action',
          'Description',
          'Owner',
      'Status',
      'Completed Date & Time',
      'Completed By',
      'Critical',
      'Carried Over',
          'Age in Shifts',
          'Originally Raised In',
          'Carried From',
          'Internal Action ID',
          'Internal Origin Handover ID',
          'Internal Source Handover ID',
          'Internal Handover ID',
        ],
        actionRows,
        [
          38, 15, 23, 14, 18,
          20, 20, 10, 30, 40,
          22, 16, 12, 14, 14,
          38, 38, 28, 28, 28,
          28,
        ]
      );

    const safetySheet =
      tableSheet(
        [
          'Handover Reference',
          'Handover Date',
          'Created Date & Time',
          'Shift',
          'Workflow State',
          'Outgoing Person',
          'Incoming Person',
          'Condition #',
          'Category',
          'Location',
          'Condition / Note',
          'Critical',
          'Photo Count',
          'Internal Handover ID',
        ],
        safetyRows,
        [
          38, 15, 23, 14, 18,
          20, 20, 12, 22, 28,
          45, 12, 14, 28,
        ]
      );

    const equipmentSheet =
      tableSheet(
        [
          'Handover Reference',
          'Handover Date',
          'Created Date & Time',
          'Shift',
          'Workflow State',
          'Outgoing Person',
          'Incoming Person',
          'Equipment #',
          'Equipment Code',
          'Status',
          'Note',
          'Critical',
          'Internal Handover ID',
        ],
        equipmentRows,
        [
          38, 15, 23, 14, 18,
          20, 20, 12, 20, 18,
          45, 12, 28,
        ]
      );

    const photoSheet =
      tableSheet(
        [
          'Handover Reference',
          'Handover Date',
          'Created Date & Time',
          'Shift',
          'Workflow State',
          'Outgoing Person',
          'Incoming Person',
          'Condition #',
          'Photo #',
          'Category',
          'Location',
          'Condition / Note',
          'Critical',
          'File Name',
          'File Type',
          'File Size (KB)',
          'Uploaded Date & Time',
          'Photo Evidence',
          'Internal Photo Reference',
          'Internal Handover ID',
        ],
        photoRows,
        [
          38, 15, 23, 14, 18,
          20, 20, 12, 10, 22,
          28, 40, 12, 30, 18,
          16, 23, 24, 42, 28,
        ]
      );

    XLSX.utils.book_append_sheet(
      workbook,
      summarySheet,
      'Summary'
    );

    XLSX.utils.book_append_sheet(
      workbook,
      handoverSheet,
      'Handovers'
    );

    XLSX.utils.book_append_sheet(
      workbook,
      actionsSheet,
      'Outstanding Actions'
    );

    XLSX.utils.book_append_sheet(
      workbook,
      safetySheet,
      'Safety Conditions'
    );

    XLSX.utils.book_append_sheet(
      workbook,
      equipmentSheet,
      'Equipment Status'
    );

    XLSX.utils.book_append_sheet(
      workbook,
      photoSheet,
      'Photo Evidence'
    );

    const pad = (value) =>
      String(value).padStart(2, '0');

    const timestamp =
      `${exportedAt.getFullYear()}-` +
      `${pad(exportedAt.getMonth() + 1)}-` +
      `${pad(exportedAt.getDate())}_` +
      `${pad(exportedAt.getHours())}` +
      `${pad(exportedAt.getMinutes())}` +
      `${pad(exportedAt.getSeconds())}`;

    // R1.4 workflow history export
    // R1.4.1 workflow actor export-name consistency
    const workflowEventIso = (value) => {
      if (!value) return "";
      const date = new Date(value);
      return Number.isNaN(date.getTime())
        ? String(value)
        : date.toISOString();
    };

    const workflowRows = selectedHandovers.flatMap((handover) => {
      const rows = [];
      const base = [
        getHandoverReference(handover),
        getHandoverDateForDisplay(handover),
        shiftLabel(handover?.shift || 'Day Shift'),
      ];

      if (handover?.createdAt) {
        rows.push([
          ...base,
          "Created",
          "",
          "DRAFT",
          exportActorLabel(handover?.createdBy),
          formatLocalDateTime(handover?.createdAt),
          workflowEventIso(handover?.createdAt),
          String(handover?.createdBy || ""),
          String(handover?.id || ""),
        ]);
      }

      if (handover?.submittedAt) {
        rows.push([
          ...base,
          "Submitted",
          "DRAFT",
          "AWAITING_ACCEPTANCE",
          exportActorLabel(handover?.submittedBy),
          formatLocalDateTime(handover?.submittedAt),
          workflowEventIso(handover?.submittedAt),
          String(handover?.submittedBy || ""),
          String(handover?.id || ""),
        ]);
      }

      if (handover?.acceptedAt) {
        rows.push([
          ...base,
          "Accepted",
          "AWAITING_ACCEPTANCE",
          "ACCEPTED",
          exportActorLabel(handover?.acceptedBy),
          formatLocalDateTime(handover?.acceptedAt),
          workflowEventIso(handover?.acceptedAt),
          String(handover?.acceptedBy || ""),
          String(handover?.id || ""),
        ]);
      }

      return rows;
    });

    const workflowSheet = XLSX.utils.aoa_to_sheet([
      [
        "Handover Reference",
        "Handover Date",
        "Shift",
        "Event",
        "From State",
        "To State",
        "Actor",
        "Event Date & Time",
        "Event Timestamp (UTC)",
        "Actor Account ID",
        "Internal Handover ID",
      ],
      ...workflowRows,
    ]);

    workflowSheet["!cols"] = [
      { wch: 38 },
      { wch: 16 },
      { wch: 22 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 24 },
      { wch: 24 },
      { wch: 30 },
      { wch: 42 },
      { wch: 28 },
    ];

    if (workflowSheet["!ref"]) {
      workflowSheet["!autofilter"] = { ref: workflowSheet["!ref"] };
    }

    if (workbook?.Sheets?.Summary) {
      XLSX.utils.sheet_add_aoa(
        workbook.Sheets.Summary,
        [["Workflow History Events", workflowRows.length]],
        { origin: -1 }
      );
    }

    XLSX.utils.book_append_sheet(
      workbook,
      workflowSheet,
      "Workflow History"
    );

    // R1.5 management KPI summary
    const normalizedWorkflowState = (handover) =>
      String(getState(handover) || "").trim().toUpperCase();

    const draftHandoversKpi = selectedHandovers.filter(
      (handover) => normalizedWorkflowState(handover) === "DRAFT"
    ).length;

    const submittedHandoversKpi = selectedHandovers.filter(
      (handover) => normalizedWorkflowState(handover) === "SUBMITTED"
    ).length;

    const acceptedHandoversKpi = selectedHandovers.filter(
      (handover) => normalizedWorkflowState(handover) === "ACCEPTED"
    ).length;

    const dayShiftHandoversKpi = selectedHandovers.filter((handover) => {
      const shift = String(handover?.shift || "").trim().toUpperCase();
      return shift === "DAY" || shift === "DAY SHIFT";
    }).length;

    const nightShiftHandoversKpi = selectedHandovers.filter((handover) => {
      const shift = String(handover?.shift || "").trim().toUpperCase();
      return shift === "NIGHT" || shift === "NIGHT SHIFT";
    }).length;

    const criticalHandoversKpi = selectedHandovers.filter((handover) =>
      handoverHasCritical(handover)
    ).length;

    const allOutstandingActionsKpi = selectedHandovers.flatMap((handover) =>
      Array.isArray(handover?.outstandingActions)
        ? handover.outstandingActions
        : []
    );

    const actionIsOpenForKpi = (action) => {
      const status = String(action?.status || "").trim().toUpperCase();
      return !["DONE", "CLOSED", "COMPLETED", "RESOLVED"].includes(status);
    };

    const openOutstandingActionsKpi = allOutstandingActionsKpi.filter(
      actionIsOpenForKpi
    ).length;

    const criticalOutstandingActionsKpi = allOutstandingActionsKpi.filter(
      (action) => Boolean(action?.critical)
    ).length;

    const safetyCriticalRecordsKpi = selectedHandovers.reduce(
      (total, handover) =>
        total +
        (Array.isArray(handover?.safetyConditions)
          ? handover.safetyConditions.filter((condition) =>
              Boolean(condition?.critical)
            ).length
          : 0),
      0
    );

    const equipmentCriticalRecordsKpi = selectedHandovers.reduce(
      (total, handover) =>
        total +
        (Array.isArray(handover?.equipment)
          ? handover.equipment.filter((item) => Boolean(item?.critical)).length
          : 0),
      0
    );

    const managementKpiRows = [
      [],
      ["Management KPI", ""],
      ["Draft Handovers", draftHandoversKpi],
      ["Submitted Handovers", submittedHandoversKpi],
      ["Accepted Handovers", acceptedHandoversKpi],
      [exportDayShiftLabel + " Handovers", dayShiftHandoversKpi],
      [exportNightShiftLabel + " Handovers", nightShiftHandoversKpi],
      ["Critical Handovers KPI", criticalHandoversKpi],
      ["Open Outstanding Actions", openOutstandingActionsKpi],
      ["Critical Outstanding Actions", criticalOutstandingActionsKpi],
      ["Safety Critical Records", safetyCriticalRecordsKpi],
      ["Equipment Critical Records", equipmentCriticalRecordsKpi],
    ];

    if (workbook?.Sheets?.Summary) {
      XLSX.utils.sheet_add_aoa(
        workbook.Sheets.Summary,
        managementKpiRows,
        { origin: -1 }
      );
    }

    // R1.6 action aging backlog KPI
    const openActionsForAgingKpi = allOutstandingActionsKpi.filter(
      actionIsOpenForKpi
    );

    const doneActionsForAgingKpi = allOutstandingActionsKpi.filter(
      (action) => !actionIsOpenForKpi(action)
    );

    const normalizedActionAgeInShifts = (action) =>
      Math.max(0, Number(action?.ageInShifts) || 0);

    const openCriticalActionsForAgingKpi = openActionsForAgingKpi.filter(
      (action) => Boolean(action?.critical)
    ).length;

    const openActionsAge0To1Kpi = openActionsForAgingKpi.filter((action) => {
      const age = normalizedActionAgeInShifts(action);
      return age >= 0 && age <= 1;
    }).length;

    const openActionsAge2To3Kpi = openActionsForAgingKpi.filter((action) => {
      const age = normalizedActionAgeInShifts(action);
      return age >= 2 && age <= 3;
    }).length;

    const openActionsAge4PlusKpi = openActionsForAgingKpi.filter(
      (action) => normalizedActionAgeInShifts(action) >= 4
    ).length;

    const oldestOpenActionShiftsKpi =
      openActionsForAgingKpi.length > 0
        ? Math.max(
            ...openActionsForAgingKpi.map(normalizedActionAgeInShifts)
          )
        : 0;

    const completionRateKpi =
      allOutstandingActionsKpi.length > 0
        ? Number(
            (
              (doneActionsForAgingKpi.length /
                allOutstandingActionsKpi.length) *
              100
            ).toFixed(1)
          )
        : 0;

    const actionAgingKpiRows = [
      [],
      ["Action Aging & Backlog KPI", ""],
      ["Open Actions", openActionsForAgingKpi.length],
      ["Open Critical Actions", openCriticalActionsForAgingKpi],
      ["Open Actions Age 0-1 Shift", openActionsAge0To1Kpi],
      ["Open Actions Age 2-3 Shifts", openActionsAge2To3Kpi],
      ["Open Actions Age 4+ Shifts", openActionsAge4PlusKpi],
      ["Oldest Open Action (Shifts)", oldestOpenActionShiftsKpi],
      ["Done Actions", doneActionsForAgingKpi.length],
      ["Completion Rate (%)", completionRateKpi],
    ];

    if (workbook?.Sheets?.Summary) {
      XLSX.utils.sheet_add_aoa(
        workbook.Sheets.Summary,
        actionAgingKpiRows,
        { origin: -1 }
      );
    }

    // R1.7 owner workload critical backlog
    // R1.7.1 case-insensitive owner normalization
    const normalizeOwnerForReporting = (action) => {
      const rawOwner = String(action?.owner || "").trim();

      return {
        key: rawOwner ? rawOwner.toLocaleLowerCase() : "__unassigned__",
        label: rawOwner || "Unassigned",
      };
    };

    const ownerWorkloadMap = openActionsForAgingKpi.reduce((map, action) => {
      const normalizedOwner = normalizeOwnerForReporting(action);
      const ownerKey = normalizedOwner.key;
      const ownerLabel = normalizedOwner.label;

      if (!map.has(ownerKey)) {
        map.set(ownerKey, {
          owner: ownerLabel,
          ownerVariantCounts: new Map(),
          openActions: 0,
          openCriticalActions: 0,
          age0To1: 0,
          age2To3: 0,
          age4Plus: 0,
          oldestOpenShifts: 0,
          actionTitles: [],
        });
      }

      const row = map.get(ownerKey);

      const variantCount = (row.ownerVariantCounts.get(ownerLabel) || 0) + 1;
      row.ownerVariantCounts.set(ownerLabel, variantCount);

      const currentLabelCount = row.ownerVariantCounts.get(row.owner) || 0;
      if (variantCount > currentLabelCount) {
        row.owner = ownerLabel;
      }

      const age = normalizedActionAgeInShifts(action);

      row.openActions += 1;
      if (Boolean(action?.critical)) {
        row.openCriticalActions += 1;
      }

      if (age <= 1) {
        row.age0To1 += 1;
      } else if (age <= 3) {
        row.age2To3 += 1;
      } else {
        row.age4Plus += 1;
      }

      row.oldestOpenShifts = Math.max(row.oldestOpenShifts, age);

      const title = String(action?.title || "").trim();
      if (title && !row.actionTitles.includes(title)) {
        row.actionTitles.push(title);
      }

      return map;
    }, new Map());

    const ownerWorkloadRows = Array.from(ownerWorkloadMap.values()).sort(
      (a, b) =>
        b.openActions - a.openActions ||
        b.openCriticalActions - a.openCriticalActions ||
        a.owner.localeCompare(b.owner)
    );

    const unassignedOwnerWorkload =
      ownerWorkloadRows.find((row) => row.owner === "Unassigned") || null;

    const ownerWithMostOpenActions =
      ownerWorkloadRows.length > 0 ? ownerWorkloadRows[0] : null;

    const ownerWithMostCriticalOpenActions =
      ownerWorkloadRows.length > 0
        ? [...ownerWorkloadRows].sort(
            (a, b) =>
              b.openCriticalActions - a.openCriticalActions ||
              b.openActions - a.openActions ||
              a.owner.localeCompare(b.owner)
          )[0]
        : null;

    const ownerSummaryRows = [
      [],
      ["Owner Workload & Critical Backlog KPI", ""],
      ["Owners with Open Actions", ownerWorkloadRows.length],
      [
        "Unassigned Open Actions",
        unassignedOwnerWorkload?.openActions || 0,
      ],
      [
        "Unassigned Critical Open Actions",
        unassignedOwnerWorkload?.openCriticalActions || 0,
      ],
      [
        "Owner with Most Open Actions",
        ownerWithMostOpenActions?.owner || "-",
      ],
      [
        "Most Open Actions by One Owner",
        ownerWithMostOpenActions?.openActions || 0,
      ],
      [
        "Owner with Most Critical Open Actions",
        ownerWithMostCriticalOpenActions?.openCriticalActions > 0
          ? ownerWithMostCriticalOpenActions.owner
          : "-",
      ],
      [
        "Most Critical Open Actions by One Owner",
        ownerWithMostCriticalOpenActions?.openCriticalActions || 0,
      ],
    ];

    if (workbook?.Sheets?.Summary) {
      XLSX.utils.sheet_add_aoa(
        workbook.Sheets.Summary,
        ownerSummaryRows,
        { origin: -1 }
      );
    }

    const ownerWorkloadSheet = XLSX.utils.aoa_to_sheet([
      [
        "Owner",
        "Open Actions",
        "Open Critical Actions",
        "Age 0-1 Shift",
        "Age 2-3 Shifts",
        "Age 4+ Shifts",
        "Oldest Open Action (Shifts)",
        "Open Action Titles",
      ],
      ...ownerWorkloadRows.map((row) => [
        row.owner,
        row.openActions,
        row.openCriticalActions,
        row.age0To1,
        row.age2To3,
        row.age4Plus,
        row.oldestOpenShifts,
        row.actionTitles.join(" | "),
      ]),
    ]);

    ownerWorkloadSheet["!cols"] = [
      { wch: 24 },
      { wch: 14 },
      { wch: 22 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 28 },
      { wch: 60 },
    ];

    if (ownerWorkloadSheet["!ref"]) {
      ownerWorkloadSheet["!autofilter"] = {
        ref: ownerWorkloadSheet["!ref"],
      };
    }

    XLSX.utils.book_append_sheet(
      workbook,
      ownerWorkloadSheet,
      "Owner Workload"
    );

    // R1.8 management trend shift performance
// R1.8.1 shift performance PIC
    const normalizeShiftForPerformance = (handover) => {
      const rawShift = String(
        handover?.shift || ""
      )
        .trim()
        .toUpperCase();

      if (
        rawShift === "DAY" ||
        rawShift === "DAY SHIFT"
      ) {
        return "Day";
      }

      if (
        rawShift === "NIGHT" ||
        rawShift === "NIGHT SHIFT"
      ) {
        return "Night";
      }

      return "Other / Unspecified";
    };

    const shiftPerformanceDisplayLabel = (value) => {
      if (value === "Day") return exportDayShiftLabel;
      if (value === "Night") return exportNightShiftLabel;
      return value;
    };

    const createShiftPerformanceBucket = (
      date,
      shift
    ) => ({
      date,
      shift,
      picNames: new Map(),
      handovers: 0,
      criticalHandovers: 0,
      totalActions: 0,
      openActions: 0,
      criticalOpenActions: 0,
      doneActions: 0,
      safetyCriticalRecords: 0,
      equipmentCriticalRecords: 0,
    });

    const addHandoverToShiftPerformanceBucket = (
      bucket,
      handover
    ) => {
      bucket.handovers += 1;
      const rawPicShift = String(
        handover?.outgoingPerson || ""
      ).trim();

      if (rawPicShift) {
        const picShiftKey =
          rawPicShift.toLowerCase();

        if (!bucket.picNames.has(picShiftKey)) {
          bucket.picNames.set(
            picShiftKey,
            rawPicShift
          );
        }
      }

      if (handoverHasCritical(handover)) {
        bucket.criticalHandovers += 1;
      }

      const actions = Array.isArray(
        handover?.outstandingActions
      )
        ? handover.outstandingActions
        : [];

      bucket.totalActions += actions.length;

      actions.forEach((action) => {
        if (actionIsOpenForKpi(action)) {
          bucket.openActions += 1;

          if (Boolean(action?.critical)) {
            bucket.criticalOpenActions += 1;
          }
        } else {
          bucket.doneActions += 1;
        }
      });

      if (Array.isArray(handover?.safetyConditions)) {
        bucket.safetyCriticalRecords +=
          handover.safetyConditions.filter(
            (condition) =>
              Boolean(condition?.critical)
          ).length;
      }

      if (Array.isArray(handover?.equipment)) {
        bucket.equipmentCriticalRecords +=
          handover.equipment.filter(
            (item) => Boolean(item?.critical)
          ).length;
      }

      return bucket;
    };

    const finalizeShiftPerformanceBucket = (
      bucket
    ) => ({
      date: bucket.date,
      shift: bucket.shift,
      picShift:
        bucket.picNames.size > 0
          ? Array.from(
              bucket.picNames.values()
            )
              .sort((a, b) =>
                a.localeCompare(b)
              )
              .join(", ")
          : bucket.handovers > 0
          ? "Unassigned"
          : "",
      handovers: bucket.handovers,
      criticalHandovers:
        bucket.criticalHandovers,
      totalActions: bucket.totalActions,
      openActions: bucket.openActions,
      criticalOpenActions:
        bucket.criticalOpenActions,
      doneActions: bucket.doneActions,
      completionRate:
        bucket.totalActions > 0
          ? Number(
              (
                (bucket.doneActions /
                  bucket.totalActions) *
                100
              ).toFixed(1)
            )
          : 0,
      safetyCriticalRecords:
        bucket.safetyCriticalRecords,
      equipmentCriticalRecords:
        bucket.equipmentCriticalRecords,
    });

    const shiftPerformanceSummaryMap = new Map([
      [
        "Day",
        createShiftPerformanceBucket(
          "All Dates",
          "Day"
        ),
      ],
      [
        "Night",
        createShiftPerformanceBucket(
          "All Dates",
          "Night"
        ),
      ],
      [
        "Other / Unspecified",
        createShiftPerformanceBucket(
          "All Dates",
          "Other / Unspecified"
        ),
      ],
    ]);

    const shiftPerformanceDateTotalMap =
      new Map();

    const shiftPerformanceDateShiftMap =
      new Map();

    selectedHandovers.forEach((handover) => {
      const shift =
        normalizeShiftForPerformance(handover);

      const date =
        handoverFilterDate(handover) ||
        "Unknown Date";

      const summaryBucket =
        shiftPerformanceSummaryMap.get(shift);

      addHandoverToShiftPerformanceBucket(
        summaryBucket,
        handover
      );

      if (
        !shiftPerformanceDateTotalMap.has(date)
      ) {
        shiftPerformanceDateTotalMap.set(
          date,
          createShiftPerformanceBucket(
            date,
            "All Shifts"
          )
        );
      }

      addHandoverToShiftPerformanceBucket(
        shiftPerformanceDateTotalMap.get(date),
        handover
      );

      const dateShiftKey =
        date + "||" + shift;

      if (
        !shiftPerformanceDateShiftMap.has(
          dateShiftKey
        )
      ) {
        shiftPerformanceDateShiftMap.set(
          dateShiftKey,
          createShiftPerformanceBucket(
            date,
            shift
          )
        );
      }

      addHandoverToShiftPerformanceBucket(
        shiftPerformanceDateShiftMap.get(
          dateShiftKey
        ),
        handover
      );
    });

    const shiftPerformanceDay =
      finalizeShiftPerformanceBucket(
        shiftPerformanceSummaryMap.get("Day")
      );

    const shiftPerformanceNight =
      finalizeShiftPerformanceBucket(
        shiftPerformanceSummaryMap.get("Night")
      );

    const shiftPerformanceOther =
      finalizeShiftPerformanceBucket(
        shiftPerformanceSummaryMap.get(
          "Other / Unspecified"
        )
      );

    const shiftPerformanceSummaryRows = [
      shiftPerformanceDay,
      shiftPerformanceNight,
    ];

    if (shiftPerformanceOther.handovers > 0) {
      shiftPerformanceSummaryRows.push(
        shiftPerformanceOther
      );
    }

    const shiftPerformanceDateSort = (a, b) => {
      if (a === "Unknown Date") return 1;
      if (b === "Unknown Date") return -1;
      return a.localeCompare(b);
    };

    const shiftPerformanceShiftOrder = {
      Day: 1,
      Night: 2,
      "Other / Unspecified": 3,
    };

    const shiftPerformanceDates = Array.from(
      shiftPerformanceDateTotalMap.keys()
    ).sort(shiftPerformanceDateSort);

    const shiftPerformanceTrendRows = [];

    shiftPerformanceDates.forEach((date) => {
      const totalBucket =
        shiftPerformanceDateTotalMap.get(date);

      shiftPerformanceTrendRows.push({
        scope: "Date Total",
        ...finalizeShiftPerformanceBucket(
          totalBucket
        ),
      });

      const dateShiftRows = Array.from(
        shiftPerformanceDateShiftMap.values()
      )
        .filter((row) => row.date === date)
        .sort(
          (a, b) =>
            (shiftPerformanceShiftOrder[
              a.shift
            ] || 99) -
            (shiftPerformanceShiftOrder[
              b.shift
            ] || 99)
        );

      dateShiftRows.forEach((row) => {
        shiftPerformanceTrendRows.push({
          scope: "Date / Shift",
          ...finalizeShiftPerformanceBucket(row),
        });
      });
    });

    const shiftPerformanceSummaryKpiRows = [
      [],
      ["Shift Performance KPI", ""],
      [
        exportDayShiftLabel + " PIC(s)",
        shiftPerformanceDay.picShift || "-",
      ],
      [
        exportNightShiftLabel + " PIC(s)",
        shiftPerformanceNight.picShift || "-",
      ],
      [
        exportDayShiftLabel + " Critical Handovers",
        shiftPerformanceDay.criticalHandovers,
      ],
      [
        exportNightShiftLabel + " Critical Handovers",
        shiftPerformanceNight.criticalHandovers,
      ],
      [
        exportDayShiftLabel + " Open Actions",
        shiftPerformanceDay.openActions,
      ],
      [
        exportNightShiftLabel + " Open Actions",
        shiftPerformanceNight.openActions,
      ],
      [
        exportDayShiftLabel + " Critical Open Actions",
        shiftPerformanceDay.criticalOpenActions,
      ],
      [
        exportNightShiftLabel + " Critical Open Actions",
        shiftPerformanceNight.criticalOpenActions,
      ],
      [
        exportDayShiftLabel + " Done Actions",
        shiftPerformanceDay.doneActions,
      ],
      [
        exportNightShiftLabel + " Done Actions",
        shiftPerformanceNight.doneActions,
      ],
      [
        exportDayShiftLabel + " Completion Rate (%)",
        shiftPerformanceDay.completionRate,
      ],
      [
        exportNightShiftLabel + " Completion Rate (%)",
        shiftPerformanceNight.completionRate,
      ],
      [
        exportDayShiftLabel + " Safety Critical Records",
        shiftPerformanceDay.safetyCriticalRecords,
      ],
      [
        exportNightShiftLabel + " Safety Critical Records",
        shiftPerformanceNight.safetyCriticalRecords,
      ],
      [
        exportDayShiftLabel + " Equipment Critical Records",
        shiftPerformanceDay.equipmentCriticalRecords,
      ],
      [
        exportNightShiftLabel + " Equipment Critical Records",
        shiftPerformanceNight.equipmentCriticalRecords,
      ],
      [
        "Other / Unspecified Shift Handovers",
        shiftPerformanceOther.handovers,
      ],
    ];

    if (workbook?.Sheets?.Summary) {
      XLSX.utils.sheet_add_aoa(
        workbook.Sheets.Summary,
        shiftPerformanceSummaryKpiRows,
        { origin: -1 }
      );
    }

    const shiftPerformanceSheetRows = [
      [
        "Scope",
        "Date",
        "Shift",
        "PIC Shift",
        "Handovers",
        "Critical Handovers",
        "Total Actions",
        "Open Actions",
        "Critical Open Actions",
        "Done Actions",
        "Completion Rate (%)",
        "Safety Critical Records",
        "Equipment Critical Records",
      ],
      ...shiftPerformanceSummaryRows.map(
        (row) => [
          "Shift Summary",
          "All Dates",
          shiftPerformanceDisplayLabel(row.shift),
      row.picShift,
          row.handovers,
          row.criticalHandovers,
          row.totalActions,
          row.openActions,
          row.criticalOpenActions,
          row.doneActions,
          row.completionRate,
          row.safetyCriticalRecords,
          row.equipmentCriticalRecords,
        ]
      ),
      ...shiftPerformanceTrendRows.map(
        (row) => [
          row.scope,
          row.date,
          shiftPerformanceDisplayLabel(row.shift),
      row.picShift,
          row.handovers,
          row.criticalHandovers,
          row.totalActions,
          row.openActions,
          row.criticalOpenActions,
          row.doneActions,
          row.completionRate,
          row.safetyCriticalRecords,
          row.equipmentCriticalRecords,
        ]
      ),
    ];

    const shiftPerformanceSheet =
      XLSX.utils.aoa_to_sheet(
        shiftPerformanceSheetRows
      );

    shiftPerformanceSheet["!cols"] = [
      { wch: 16 },
      { wch: 16 },
      { wch: 22 },
      { wch: 28 },
      { wch: 12 },
      { wch: 20 },
      { wch: 15 },
      { wch: 14 },
      { wch: 24 },
      { wch: 14 },
      { wch: 22 },
      { wch: 24 },
      { wch: 28 },
    ];

    if (shiftPerformanceSheet["!ref"]) {
      shiftPerformanceSheet["!autofilter"] = {
        ref: shiftPerformanceSheet["!ref"],
      };
    }

    XLSX.utils.book_append_sheet(
      workbook,
      shiftPerformanceSheet,
      "Shift Performance"
    );

    XLSX.writeFile(
      workbook,
      `ShiftBridge_Export_${timestamp}.xlsx`,
      {
        compression: true,
      }
    );

    setMessage(
      `Excel export created for ${selectedHandovers.length} handover(s).`
    );
  } catch (err) {
    console.error(err);

    setMessage(
      getActionErrorMessage(
        err,
        'Failed to create Excel export. Please try again.'
      )
    );
  }
};
const activeFilterCount =
    (normalizedSearch ? 1 : 0) +
    (filterState !== 'ALL' ? 1 : 0) +
    (filterShift !== 'ALL' ? 1 : 0) +
    (filterCriticalOnly ? 1 : 0) +
    (filterDateFrom ? 1 : 0) +
    (filterDateTo ? 1 : 0);

  const clearHandoverFilters = () => {
    setFilterSearch('');
    setFilterState('ALL');
    setFilterShift('ALL');
    setFilterCriticalOnly(false);
    setFilterDateFrom('');
    setFilterDateTo('');
  };

  // R1.3 reporting date presets
  const toReportingDateInputValue = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const applyReportingDatePreset = (preset) => {
    if (preset === "clear") {
      setFilterDateFrom("");
      setFilterDateTo("");
      return;
    }

    const today = new Date();
    today.setHours(12, 0, 0, 0);

    let from = new Date(today);
    const to = new Date(today);

    if (preset === "last7") {
      from.setDate(from.getDate() - 6);
    } else if (preset === "month") {
      from = new Date(
        today.getFullYear(),
        today.getMonth(),
        1,
        12,
        0,
        0,
        0
      );
    }

    setFilterDateFrom(toReportingDateInputValue(from));
    setFilterDateTo(toReportingDateInputValue(to));
  };

  const reportingPresetButtonStyle = {
    padding: "6px 10px",
    border: "1px solid #B3BAC5",
    borderRadius: "6px",
    background: "#FFFFFF",
    color: "#172B4D",
    fontWeight: "600",
    fontSize: "12px",
    cursor: "pointer",
    whiteSpace: "nowrap",
  };

  const criticalBadgeStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: '6px',
    padding: '2px 7px',
    borderRadius: '999px',
    border: '1px solid #FFD2CC',
    background: '#FFECEB',
    color: '#AE2A19',
    fontSize: '10px',
    fontWeight: '700',
    letterSpacing: '0.35px',
    lineHeight: '1.3',
    verticalAlign: 'middle',
  };

  const getHandoverStateBadgeStyle = (state) => {
    const normalizedState = state || 'DRAFT';

    const palettes = {
      DRAFT: {
        background: '#E9F2FF',
        color: '#0C66E4',
        border: '#B8D7FF',
      },
      SUBMITTED: {
        background: '#FFF7D6',
        color: '#974F0C',
        border: '#F5CD47',
      },
      ACCEPTED: {
        background: '#DCFFF1',
        color: '#216E4E',
        border: '#7EE2B8',
      },
    };

    const selected =
      palettes[normalizedState] || {
        background: '#F1F2F4',
        color: '#44546F',
        border: '#B3B9C4',
      };

    return {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '3px 8px',
      borderRadius: '999px',
      border: '1px solid ' + selected.border,
      background: selected.background,
      color: selected.color,
      fontSize: '11px',
      fontWeight: '700',
      letterSpacing: '0.35px',
      lineHeight: '1.2',
      whiteSpace: 'nowrap',
    };
  };

  // R1.9 responsive readability polish
// R1.10 accepted action lifecycle
const cardStyle = {
    border: '1px solid #DFE1E6',
    borderRadius: '12px',
    padding: '20px',
    background: '#FFFFFF',
    minHeight: '116px',
    boxSizing: 'border-box',
    minWidth: 0,
    maxWidth: "100%",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
    boxShadow: '0 1px 2px rgba(9, 30, 66, 0.08)',
  };

  const labelStyle = {
    fontSize: '11px',
    fontWeight: '700',
    color: '#6B778C',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    marginBottom: '8px',
  };

  const fieldStyle = {
    width: '100%',
    boxSizing: 'border-box',
    minWidth: 0,
    maxWidth: "100%",
    padding: '10px 12px',
    border: '1px solid #B3B9C4',
    borderRadius: '6px',
    fontSize: '14px',
    lineHeight: '1.4',
    color: '#172B4D',
    background: '#FFFFFF',
  };

  const fieldGroupStyle = {
    marginBottom: '18px',
    minWidth: 0,
    maxWidth: "100%",
  };

  const messageLooksLikeError =
    message &&
    /^(failed|unable|invalid|only|unknown|handover not found|please fix)/i.test(
      message
    );

  return (
    <div
      className="shiftbridge-app"
      style={{
        padding: '24px 28px 40px',
        maxWidth: '1200px',
        width: "100%",
        minWidth: 0,
        boxSizing: "border-box",
        overflowX: "hidden",
        margin: '0 auto',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        fontSize: '14px',
        lineHeight: '1.45',
        color: '#172B4D',
      }}
    >
      <style>{`
        .shiftbridge-app {
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
          overflow-wrap: anywhere;
        }

        .shiftbridge-app *,
        .shiftbridge-app *::before,
        .shiftbridge-app *::after {
          box-sizing: border-box;
        }

        .shiftbridge-app input,
        .shiftbridge-app select,
        .shiftbridge-app textarea,
        .shiftbridge-app button {
          max-width: 100%;
        }

        .shiftbridge-app img {
          max-width: 100%;
          height: auto;
        }

        .shiftbridge-app input:focus-visible,
        .shiftbridge-app select:focus-visible,
        .shiftbridge-app textarea:focus-visible,
        .shiftbridge-app button:focus-visible {
          outline: 2px solid #0C66E4;
          outline-offset: 2px;
        }

        @media (max-width: 900px) {
          .shiftbridge-app {
            padding: 20px 18px 36px !important;
          }
        }

        @media (max-width: 640px) {
          .shiftbridge-app {
            padding: 16px 12px 32px !important;
          }

          .shiftbridge-app button {
            white-space: normal !important;
          }

          .shiftbridge-app input,
          .shiftbridge-app select,
          .shiftbridge-app textarea {
            font-size: 16px;
          }
        }
      `}</style>
      <div
        style={{
          marginBottom: '28px',
          display: 'flex',
          justifyContent:
            'space-between',
          gap: '16px',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1
            style={{
              marginBottom: '6px',
            }}
          >
            ShiftBridge
          </h1>

          <p
            style={{
              margin: 0,
              color: '#6B778C',
            }}
          >
            Structured shift handovers for Jira teams.
            
          </p>

          <p
            style={{
              marginTop: '8px',
              marginBottom: 0,
              fontSize: '13px',
              color: '#6B778C',
            }}
          >
            Project / Site:{' '}
            <strong>
              {projectDisplayName}
            </strong>
            {' • '}
            Jira Project:{' '}
            <strong>
              {project?.key || 'Unknown'}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSettingsDraft(settings);

            setShowSettings(
              (current) => !current
            );

            setMessage('');
          }}
          style={{
            padding: '9px 14px',
            border:
              '1px solid #B3B9C4',
            borderRadius: '6px',
            background: '#FFFFFF',
            color: '#172B4D',
            fontWeight: '600',
            cursor: 'pointer',
          }}
        >
          {showSettings
            ? 'Close Settings'
            : 'Settings'}
        </button>
      </div>

      {showSettings && (
        <div
          style={{
            border:
              '1px solid #DFE1E6',
            borderRadius: '10px',
            padding: '24px',
            background: '#FFFFFF',
            marginBottom: '20px',
          }}
        >
          <h2
            style={{
              margin: '0 0 6px 0',
            }}
          >
            Minimal Settings
          </h2>

          <p
            style={{
              color: '#6B778C',
              margin: '0 0 16px 0',
              lineHeight: '1.45',
            }}
          >
            Display labels only.
            Stored handover values
            remain canonical.
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(250px, 1fr))',
              columnGap: '14px',
              rowGap: '16px',
            }}
          >
            <div>
              <label>
                <strong>
                  Project / Site
                  Display Name
                </strong>
              </label>

              <input
                value={
                  settingsDraft
                    .projectDisplayName ||
                  ''
                }
                onChange={(event) =>
                  updateSettingsDraft(
                    null,
                    'projectDisplayName',
                    event.target.value
                  )
                }
                placeholder={
                  project?.key ||
                  'Optional'
                }
                maxLength={80}
                style={{
                  ...fieldStyle,
                  marginTop: '6px',
                }}
              />
            </div>

            <div style={{ gridColumn: "1 / -1", order: -1 }}>
              <div
                style={{
                  marginBottom: "18px",
                  padding: "14px",
                  border: "1px solid #DFE1E6",
                  borderRadius: "8px",
                  background: "#F7F8F9",
                }}
              >
                <strong>Workspace configuration</strong>
                <div
                  style={{
                    marginTop: "6px",
                    color: "#6B778C",
                    lineHeight: 1.5,
                  }}
                >
                  Settings are saved for this Jira project. Customize the display labels to match your team's terminology.
                </div>
                <div
                  style={{
                    marginTop: "10px",
                    color: "#42526E",
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Shift labels:</strong> Rename Day Shift and Night Shift without changing the underlying shift workflow.
                </div>
                <div
                  style={{
                    marginTop: "6px",
                    color: "#42526E",
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Operational status labels:</strong> Rename Normal, Reduced, Stopped, and Critical while keeping their underlying status values unchanged.
                </div>
              </div>
              <label>
                <strong>
                  Day shift display label
                </strong>
              </label>

              <input
                value={
                  settingsDraft
                    .shiftLabels
                    ?.day || ''
                }
                onChange={(event) =>
                  updateSettingsDraft(
                    'shiftLabels',
                    'day',
                    event.target.value
                  )
                }
                maxLength={80}
                style={{
                  ...fieldStyle,
                  marginTop: '6px',
                }}
              />
            </div>

            <div>
              <label>
                <strong>
                  Night shift display label
                </strong>
              </label>

              <input
                value={
                  settingsDraft
                    .shiftLabels
                    ?.night || ''
                }
                onChange={(event) =>
                  updateSettingsDraft(
                    'shiftLabels',
                    'night',
                    event.target.value
                  )
                }
                maxLength={80}
                style={{
                  ...fieldStyle,
                  marginTop: '6px',
                }}
              />
            </div>

            {[
              ['normal', 'Normal'],
              ['reduced', 'Reduced'],
              ['stopped', 'Stopped'],
              ['critical', 'Critical'],
            ].map(
              ([
                key,
                canonical,
              ]) => (
                <div key={key}>
                  <label>
                    <strong>
                      {canonical}
                      {' '}
                      Status Label
                    </strong>
                  </label>

                  <input
                    value={
                      settingsDraft
                        .productionStatusLabels
                        ?.[key] ||
                      ''
                    }
                    onChange={(
                      event
                    ) =>
                      updateSettingsDraft(
                        'productionStatusLabels',
                        key,
                        event.target.value
                      )
                    }
                    maxLength={80}
                    style={{
                      ...fieldStyle,
                      marginTop: '6px',
                    }}
                  />
                </div>
              )
            )}
          </div>

          <div
            style={{
              marginTop: '18px',
              display: 'flex',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              disabled={
                savingSettings
              }
              onClick={
                handleSaveSettings
              }
              style={{
                padding:
                  '9px 16px',
                border: 'none',
                borderRadius:
                  '6px',
                background:
                  '#0C66E4',
                color: '#FFFFFF',
                fontWeight: '600',
                cursor:
                  savingSettings
                    ? 'not-allowed'
                    : 'pointer',
                opacity:
                  savingSettings
                    ? 0.65
                    : 1,
              }}
            >
              {savingSettings
                ? 'Saving...'
                : 'Save Settings'}
            </button>

            <button
              type="button"
              disabled={
                savingSettings
              }
              onClick={
                handleCancelSettings
              }
              style={{
                padding:
                  '9px 16px',
                border:
                  '1px solid #B3B9C4',
                borderRadius:
                  '6px',
                background:
                  '#FFFFFF',
                color: '#172B4D',
                fontWeight: '600',
                cursor:
                  savingSettings
                    ? 'not-allowed'
                    : 'pointer',
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {message && (
        <div
          role="status"
          style={{
            padding: '12px 16px',
            marginBottom: '20px',
            borderRadius: '6px',
            border: messageLooksLikeError
              ? '1px solid #FFD2CC'
              : '1px solid #BAF3DB',
            background: messageLooksLikeError
              ? '#FFF4F2'
              : '#DCFFF1',
            color: messageLooksLikeError
              ? '#AE2A19'
              : '#216E4E',
          }}
        >
          {message}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
          gap: '16px',
          marginBottom: '28px',
        }}
      >
        <div style={cardStyle}>
          <div style={labelStyle}>Current Shift</div>

          <h2 style={{ margin: '0 0 8px 0' }}>
            {shiftLabel(
              latest?.shift ||
              'Day Shift'
            )}
          </h2>

          <p style={{ margin: 0, color: '#6B778C' }}>
            {latest
              ? `${latest.outgoingPerson} → ${latest.incomingPerson}`
              : 'No active handover yet'}
          </p>
        </div>

        <div style={cardStyle}>
          <div style={labelStyle}>Open Items</div>
          <h2 style={{ margin: '0 0 8px 0' }}>{openItems}</h2>
          <p style={{ margin: 0, color: '#6B778C' }}>
            Handovers with outstanding items
          </p>
        </div>

        <div style={cardStyle}>
          <div style={labelStyle}>Critical Alerts</div>
          <h2 style={{ margin: '0 0 8px 0' }}>{criticalAlerts}</h2>
          <p style={{ margin: 0, color: '#6B778C' }}>
            Handovers with critical alerts
          </p>
        </div>

        <div style={cardStyle}>
          <div style={labelStyle}>Equipment Issues</div>
          <h2 style={{ margin: '0 0 8px 0' }}>{equipmentIssues}</h2>
          <p style={{ margin: 0, color: '#6B778C' }}>
            Handovers with equipment issues
          </p>
        </div>
      </div>

      <div
        style={{
          border: '1px solid #DFE1E6',
          borderRadius: '10px',
          padding: '24px',
          background: '#FFFFFF',
          marginBottom: '20px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 style={{ margin: '0 0 6px 0' }}>Shift Handover</h2>
            <p style={{ margin: 0, color: '#6B778C' }}>
              Record important operational information for the next shift.
            </p>
          </div>

          <button
            type="button"
            disabled={showForm}
            onClick={() => {
              setShowForm(true);
              setMessage('');
            }}
            style={{
              padding: '10px 18px',
              border: 'none',
              borderRadius: '6px',
              background: '#0C66E4',
              color: '#FFFFFF',
              fontWeight: '600',
              cursor: showForm
                ? 'not-allowed'
                : 'pointer',
              opacity: showForm ? 0.6 : 1,
            }}
          >
            {showForm
              ? 'New Handover Open'
              : '+ New Handover'}
          </button>
        </div>
      </div>

      {showForm && (
        <div
          style={{
            border: '1px solid #DFE1E6',
            borderRadius: '10px',
            padding: '24px',
            background: '#FFFFFF',
            marginBottom: '20px',
          }}
        >
          <h2 style={{ marginTop: 0 }}>New Shift Handover</h2>

          <form onSubmit={handleSave}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                gap: '16px',
              }}
            >
              <div
                style={{
                  ...fieldGroupStyle,
                  position: 'relative',
                }}
              >
                <label>
                  <strong>Handover Date *</strong>
                </label>

                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={handoverCalendarOpen}
                  onClick={() => {
                    const selected =
                      parseHandoverDate(form.handoverDate);

                    if (selected) {
                      setHandoverCalendarMonth(
                        new Date(
                          selected.getFullYear(),
                          selected.getMonth(),
                          1
                        )
                      );
                    }

                    setHandoverCalendarOpen((open) => !open);
                  }}
                  style={{
                    ...fieldStyle,
                    width: '100%',
                    minHeight: '32px',
                    marginTop: '8px',
                    border: '1px solid #A5ADBA',
                    borderRadius: '3px',
                    background: '#FFFFFF',
                    boxSizing: 'border-box',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    textAlign: 'left',
                    color: '#172B4D',
                  }}
                >
                  <span>
                    {formatHandoverDateInput(form.handoverDate) ||
                      'Select date'}
                  </span>

                  <span
                    aria-hidden="true"
                    style={{
                      width: 0,
                      height: 0,
                      borderLeft: '4px solid transparent',
                      borderRight: '4px solid transparent',
                      borderTop: '5px solid #42526E',
                      marginLeft: '8px',
                    }}
                  />
                </button>

                {handoverCalendarOpen && (
                  <div
                    role="dialog"
                    aria-label="Choose handover date"
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      left: 0,
                      zIndex: 100,
                      width: '280px',
                      padding: '12px',
                      border: '1px solid #A5ADBA',
                      borderRadius: '6px',
                      background: '#FFFFFF',
                      boxShadow: '0 4px 12px rgba(9, 30, 66, 0.18)',
                      boxSizing: 'border-box',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        marginBottom: '10px',
                      }}
                    >
                      <button
                        type="button"
                        aria-label="Previous month"
                        onClick={() =>
                          setHandoverCalendarMonth((current) =>
                            new Date(
                              current.getFullYear(),
                              current.getMonth() - 1,
                              1
                            )
                          )
                        }
                        style={{
                          width: '30px',
                          height: '28px',
                          border: '1px solid #DFE1E6',
                          borderRadius: '3px',
                          background: '#FFFFFF',
                          cursor: 'pointer',
                          fontWeight: '700',
                        }}
                      >
                        {'<'}
                      </button>

                      <strong
                        style={{
                          color: '#172B4D',
                          fontSize: '13px',
                          textAlign: 'center',
                          flex: 1,
                        }}
                      >
                        {getHandoverMonthLabel(
                          handoverCalendarMonth
                        )}
                      </strong>

                      <button
                        type="button"
                        aria-label="Next month"
                        onClick={() =>
                          setHandoverCalendarMonth((current) =>
                            new Date(
                              current.getFullYear(),
                              current.getMonth() + 1,
                              1
                            )
                          )
                        }
                        style={{
                          width: '30px',
                          height: '28px',
                          border: '1px solid #DFE1E6',
                          borderRadius: '3px',
                          background: '#FFFFFF',
                          cursor: 'pointer',
                          fontWeight: '700',
                        }}
                      >
                        {'>'}
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(7, 1fr)',
                        gap: '2px',
                        marginBottom: '4px',
                      }}
                    >
                      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(
                        (day) => (
                          <div
                            key={day}
                            style={{
                              padding: '4px 0',
                              textAlign: 'center',
                              color: '#6B778C',
                              fontSize: '11px',
                              fontWeight: '700',
                            }}
                          >
                            {day}
                          </div>
                        )
                      )}
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(7, 1fr)',
                        gap: '2px',
                      }}
                    >
                      {getHandoverCalendarDays(
                        handoverCalendarMonth
                      ).map((item) => {
                        const selected =
                          item.value === form.handoverDate;
                        const today =
                          item.value === getLocalDateInputValue();

                        return (
                          <button
                            key={item.value}
                            type="button"
                            onClick={() => {
                              setForm((current) => ({
                                ...current,
                                handoverDate: item.value,
                              }));
                              setHandoverCalendarOpen(false);
                            }}
                            style={{
                              height: '30px',
                              padding: 0,
                              border: today && !selected
                                ? '1px solid #0C66E4'
                                : '1px solid transparent',
                              borderRadius: '3px',
                              background: selected
                                ? '#0C66E4'
                                : '#FFFFFF',
                              color: selected
                                ? '#FFFFFF'
                                : item.currentMonth
                                  ? '#172B4D'
                                  : '#A5ADBA',
                              cursor: 'pointer',
                              fontSize: '12px',
                              fontWeight: selected ? '700' : '400',
                            }}
                          >
                            {item.day}
                          </button>
                        );
                      })}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: '10px',
                        paddingTop: '8px',
                        borderTop: '1px solid #DFE1E6',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const today = new Date();
                          const value = getLocalDateInputValue(today);

                          setForm((current) => ({
                            ...current,
                            handoverDate: value,
                          }));

                          setHandoverCalendarMonth(
                            new Date(
                              today.getFullYear(),
                              today.getMonth(),
                              1
                            )
                          );

                          setHandoverCalendarOpen(false);
                        }}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#0C66E4',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: '600',
                          padding: '4px',
                        }}
                      >
                        Today
                      </button>

                      <button
                        type="button"
                        onClick={() => setHandoverCalendarOpen(false)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#42526E',
                          cursor: 'pointer',
                          fontSize: '12px',
                          padding: '4px',
                        }}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div style={fieldGroupStyle}>
                <label><strong>Shift</strong></label>

                <select
                  name="shift"
                  value={form.shift}
                  onChange={handleChange}
                  style={{ ...fieldStyle, marginTop: '8px' }}
                >
                  <option value="Day Shift">
                    {shiftLabel(
                      'Day Shift'
                    )}
                  </option>

                  <option value="Night Shift">
                    {shiftLabel(
                      'Night Shift'
                    )}
                  </option>
                </select>
              </div>

              <div style={fieldGroupStyle}>
                <label>
                  <strong>
                    Outgoing Person <span style={{ color: '#AE2A19' }}>*</span>
                  </strong>
                </label>

                <input
                  name="outgoingPerson"
                  value={form.outgoingPerson}
                  onChange={handleChange}
                  placeholder="Name / role"
                  style={{ ...fieldStyle, marginTop: '8px' }}
                />
              </div>

              <div style={fieldGroupStyle}>
                <label>
                  <strong>
                    Incoming Person <span style={{ color: '#AE2A19' }}>*</span>
                  </strong>
                </label>

                <input
                  name="incomingPerson"
                  value={form.incomingPerson}
                  onChange={handleChange}
                  placeholder="Name / role"
                  style={{ ...fieldStyle, marginTop: '8px' }}
                />
              </div>
            </div>

            <div style={fieldGroupStyle}>
              <label>
                <strong>Production / Operating Status</strong>
              </label>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns:
                    'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
                  gap: '10px',
                  marginTop: '8px',
                }}
              >
                <select
                  name="productionStatus"
                  value={form.productionStatus}
                  onChange={handleChange}
                  style={fieldStyle}
                >
                  <option value="Normal">
                    {productionStatusLabel(
                      'Normal'
                    )}
                  </option>

                  <option value="Reduced">
                    {productionStatusLabel(
                      'Reduced'
                    )}
                  </option>

                  <option value="Stopped">
                    {productionStatusLabel(
                      'Stopped'
                    )}
                  </option>

                  <option value="Critical">
                    {productionStatusLabel(
                      'Critical'
                    )}
                  </option>
                </select>

                <input
                  name="productionNote"
                  value={form.productionNote}
                  onChange={handleChange}
                  placeholder="Operational note, e.g. delay, constraint, or reduced output"
                  style={fieldStyle}
                />
              </div>
            </div>

            <div style={fieldGroupStyle}>
              <label><strong>Operational Notes</strong></label>

              <textarea
                name="operationalNotes"
                value={form.operationalNotes}
                onChange={handleChange}
                rows="4"
                placeholder="What happened during this shift?"
                style={{ ...fieldStyle, marginTop: '8px', resize: 'vertical' }}
              />
            </div>

            <div style={fieldGroupStyle}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  marginBottom: '10px',
                }}
              >
                <div>
                  <label>
                    <strong>Outstanding Actions</strong>
                  </label>

                  <div
                    style={{
                      marginTop: '4px',
                      fontSize: '13px',
                      color: '#6B778C',
                    }}
                  >
                    Record work that must continue or be followed up.
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: '8px',
                    flexWrap: 'wrap',
                  }}
                >
                  {carryoverCount > 0 && (
                    <button
                      type="button"
                      onClick={handleCarryoverActions}
                      style={{
                        padding: '8px 14px',
                        border: '1px solid #1F845A',
                        borderRadius: '6px',
                        background: '#FFFFFF',
                        color: '#1F845A',
                        fontWeight: '600',
                        cursor: 'pointer',
                      }}
                    >
                      Carry Forward ({carryoverCount})
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={addOutstandingAction}
                    style={{
                      padding: '8px 14px',
                      border: '1px solid #0C66E4',
                      borderRadius: '6px',
                      background: '#FFFFFF',
                      color: '#0C66E4',
                      fontWeight: '600',
                      cursor: 'pointer',
                    }}
                  >
                    + Add Action
                  </button>
                </div>
              </div>

              {(form.outstandingActions || []).length === 0 ? (
                <div
                  style={{
                    padding: '16px',
                    border: '1px dashed #B3B9C4',
                    borderRadius: '8px',
                    color: '#6B778C',
                    background: '#F7F8F9',
                  }}
                >
                  No outstanding actions added.
                </div>
              ) : (
                (form.outstandingActions || []).map(
                  (action, index) => (
                    <div
                      key={index}
                      style={{
                        padding: '14px',
                        marginBottom: '10px',
                        border: '1px solid #DFE1E6',
                        borderRadius: '8px',
                        background: '#F7F8F9',
                      }}
                    >
                      {action.carriedOver && (
                        <div
                          style={{
                            marginBottom: '10px',
                            color: '#1F845A',
                            fontSize: '12px',
                            fontWeight: '700',
                          }}
                        >
                          CARRYOVER • AGE{' '}
                          {action.ageInShifts || 1} SHIFT(S)
                        </div>
                      )}

                      <div>
                        <label>
                          <strong>Action</strong>
                        </label>

                        <input
                          value={action.title}
                          onChange={(event) =>
                            updateOutstandingAction(
                              index,
                              'title',
                              event.target.value
                            )
                          }
                          placeholder="e.g. repair Unit 02"
                          style={{
                            ...fieldStyle,
                            marginTop: '6px',
                          }}
                        />
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns:
                            'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
                          gap: '10px',
                          marginTop: '10px',
                        }}
                      >
                        <div>
                          <label>
                            <strong>Owner</strong>
                          </label>

                          <input
                            value={action.owner}
                            onChange={(event) =>
                              updateOutstandingAction(
                                index,
                                'owner',
                                event.target.value
                              )
                            }
                            placeholder="Optional owner"
                            style={{
                              ...fieldStyle,
                              marginTop: '6px',
                            }}
                          />
                        </div>

                        <div>
                          <label>
                            <strong>Status</strong>
                          </label>

                          <select
                            value={action.status}
                            onChange={(event) =>
                              updateOutstandingAction(
                                index,
                                'status',
                                event.target.value
                              )
                            }
                            style={{
                              ...fieldStyle,
                              marginTop: '6px',
                            }}
                          >
                            <option value="Open">
                              Open
                            </option>

                            <option value="In Progress">
                              In Progress
                            </option>

                            {/* P2 action completion integrity
                                Done is intentionally unavailable here.
                                Use Mark Done after saving so completion
                                metadata is generated by the server. */}
                          </select>
                        </div>
                      </div>

                      <div style={{ marginTop: '10px' }}>
                        <label>
                          <strong>Description</strong>
                        </label>

                        <input
                          value={action.description}
                          onChange={(event) =>
                            updateOutstandingAction(
                              index,
                              'description',
                              event.target.value
                            )
                          }
                          placeholder="Optional follow-up detail"
                          style={{
                            ...fieldStyle,
                            marginTop: '6px',
                          }}
                        />
                      </div>

                      <div
                        style={{
                          marginTop: '12px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '12px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <label
                          style={{
                            display: 'flex',
                            gap: '8px',
                            alignItems: 'center',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(action.critical)}
                            onChange={(event) =>
                              updateOutstandingAction(
                                index,
                                'critical',
                                event.target.checked
                              )
                            }
                          />

                          <strong>Critical Action</strong>
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            removeOutstandingAction(index)
                          }
                          style={{
                            padding: '7px 12px',
                            border: '1px solid #B3B9C4',
                            borderRadius: '6px',
                            background: '#FFFFFF',
                            color: '#AE2A19',
                            fontWeight: '600',
                            cursor: 'pointer',
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  )
                )
              )}
            </div>

            <div style={fieldGroupStyle}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  marginBottom: '10px',
                }}
              >
                <div>
                  <label>
                    <strong>Safety / Site Conditions</strong>
                  </label>

                  <div
                    style={{
                      marginTop: '4px',
                      fontSize: '13px',
                      color: '#6B778C',
                    }}
                  >
                    Record hazards or site conditions for the incoming shift.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={addSafetyCondition}
                  style={{
                    padding: '8px 14px',
                    border: '1px solid #0C66E4',
                    borderRadius: '6px',
                    background: '#FFFFFF',
                    color: '#0C66E4',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >
                  + Add Condition
                </button>
              </div>

              {(form.safetyConditions || []).length === 0 ? (
                <div
                  style={{
                    padding: '16px',
                    border: '1px dashed #B3B9C4',
                    borderRadius: '8px',
                    color: '#6B778C',
                    background: '#F7F8F9',
                  }}
                >
                  No safety or site conditions added.
                </div>
              ) : (
                (form.safetyConditions || []).map(
                  (condition, index) => (
                    <div
                      key={index}
                      style={{
                        padding: '14px',
                        marginBottom: '10px',
                        border: '1px solid #DFE1E6',
                        borderRadius: '8px',
                        background: '#F7F8F9',
                      }}
                    >
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns:
                            'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
                          gap: '10px',
                        }}
                      >
                        <div>
                          <label><strong>Category</strong></label>

                          <select
                            value={condition.category}
                            onChange={(event) =>
                              updateSafetyCondition(
                                index,
                                'category',
                                event.target.value
                              )
                            }
                            style={{
                              ...fieldStyle,
                              marginTop: '6px',
                            }}
                          >
                            <option value="Ground / Surface">
                              Ground / Surface
                            </option>

                            <option value="Road / Access">
                              Road / Access
                            </option>

                            <option value="Restricted Area">
                              Restricted Area
                            </option>

                            <option value="Lighting">
                              Lighting
                            </option>

                            <option value="Visibility / Weather">
                              Visibility / Weather
                            </option>

                            <option value="Other">
                              Other
                            </option>
                          </select>
                        </div>

                        <div>
                          <label><strong>Location</strong></label>

                          <input
                            value={condition.location}
                            onChange={(event) =>
                              updateSafetyCondition(
                                index,
                                'location',
                                event.target.value
                              )
                            }
                            placeholder="e.g. Area A / Zone 3 / Loading Bay"
                            style={{
                              ...fieldStyle,
                              marginTop: '6px',
                            }}
                          />
                        </div>
                      </div>

                      <div style={{ marginTop: '10px' }}>
                        <label>
                          <strong>Condition / Note</strong>
                        </label>

                        <input
                          value={condition.note}
                          onChange={(event) =>
                            updateSafetyCondition(
                              index,
                              'note',
                              event.target.value
                            )
                          }
                          placeholder="Describe hazard or site condition"
                          style={{
                            ...fieldStyle,
                            marginTop: '6px',
                          }}
                        />
                      </div>

                      <div style={{ marginTop: '12px' }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <strong>Photo Evidence</strong>
                            <div
                              style={{
                                marginTop: '3px',
                                fontSize: '12px',
                                color: '#6B778C',
                              }}
                            >
                              Optional · JPG/PNG/WebP · max 5 MB · up to 3 photos
                            </div>
                          </div>

                          <label
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '7px 12px',
                              border: '1px solid #0C66E4',
                              borderRadius: '6px',
                              background: '#FFFFFF',
                              color: '#0C66E4',
                              fontWeight: '600',
                              cursor:
                                uploadingSafetyPhotoIndex === index ||
                                (condition.photos || []).length >= SAFETY_PHOTO_MAX_COUNT
                                  ? 'not-allowed'
                                  : 'pointer',
                              opacity:
                                uploadingSafetyPhotoIndex === index ||
                                (condition.photos || []).length >= SAFETY_PHOTO_MAX_COUNT
                                  ? 0.6
                                  : 1,
                            }}
                          >
                            {uploadingSafetyPhotoIndex === index
                              ? 'Uploading...'
                              : '+ Add Photo'}

                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              multiple
                              disabled={
                                uploadingSafetyPhotoIndex === index ||
                                (condition.photos || []).length >= SAFETY_PHOTO_MAX_COUNT
                              }
                              onChange={(event) =>
                                handleSafetyPhotoUpload(index, event)
                              }
                              style={{ display: 'none' }}
                            />
                          </label>
                        </div>

                        {(condition.photos || []).length > 0 && (
                          <div
                            style={{
                              display: 'flex',
                              gap: '10px',
                              flexWrap: 'wrap',
                              marginTop: '10px',
                            }}
                          >
                            {(condition.photos || []).map((photo, photoIndex) => (
                              <div
                                key={photo.key || photoIndex}
                                style={{
                                  width: '150px',
                                  padding: '8px',
                                  border: '1px solid #DFE1E6',
                                  borderRadius: '8px',
                                  background: '#FFFFFF',
                                }}
                              >
                                {photo.previewUrl ? (
                                  <img
                                    src={photo.previewUrl}
                                    alt={photo.name || 'Safety evidence'}
                                    style={{
                                      width: '100%',
                                      height: '90px',
                                      objectFit: 'cover',
                                      borderRadius: '6px',
                                      display: 'block',
                                    }}
                                  />
                                ) : (
                                  <div
                                    style={{
                                      height: '90px',
                                      borderRadius: '6px',
                                      background: '#F1F2F4',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      color: '#6B778C',
                                      fontSize: '12px',
                                    }}
                                  >
                                    Photo attached
                                  </div>
                                )}

                                <div
                                  title={photo.name}
                                  style={{
                                    marginTop: '7px',
                                    fontSize: '12px',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {photo.name || `Photo ${photoIndex + 1}`}
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    removeSafetyPhoto(index, photoIndex)
                                  }
                                  style={{
                                    marginTop: '7px',
                                    width: '100%',
                                    padding: '5px 8px',
                                    border: '1px solid #B3B9C4',
                                    borderRadius: '5px',
                                    background: '#FFFFFF',
                                    color: '#AE2A19',
                                    cursor: 'pointer',
                                    fontWeight: '600',
                                  }}
                                >
                                  Remove Photo
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div
                        style={{
                          marginTop: '12px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '12px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <label
                          style={{
                            display: 'flex',
                            gap: '8px',
                            alignItems: 'center',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(condition.critical)}
                            onChange={(event) =>
                              updateSafetyCondition(
                                index,
                                'critical',
                                event.target.checked
                              )
                            }
                          />

                          <strong>Critical</strong>
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            removeSafetyCondition(index)
                          }
                          style={{
                            padding: '7px 12px',
                            border: '1px solid #B3B9C4',
                            borderRadius: '6px',
                            background: '#FFFFFF',
                            color: '#AE2A19',
                            fontWeight: '600',
                            cursor: 'pointer',
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  )
                )
              )}
            </div>

            <div style={fieldGroupStyle}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  marginBottom: '10px',
                }}
              >
                <div>
                  <label><strong>Equipment Status</strong></label>
                  <div
                    style={{
                      marginTop: '4px',
                      fontSize: '13px',
                      color: '#6B778C',
                    }}
                  >
                    Record equipment condition for the incoming shift.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={addEquipment}
                  style={{
                    padding: '8px 14px',
                    border: '1px solid #0C66E4',
                    borderRadius: '6px',
                    background: '#FFFFFF',
                    color: '#0C66E4',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >
                  + Add Equipment
                </button>
              </div>

              {(form.equipment || []).length === 0 ? (
                <div
                  style={{
                    padding: '16px',
                    border: '1px dashed #B3B9C4',
                    borderRadius: '8px',
                    color: '#6B778C',
                    background: '#F7F8F9',
                  }}
                >
                  No equipment added yet.
                </div>
              ) : (
                (form.equipment || []).map((equipment, index) => (
                  <div
                    key={index}
                    style={{
                      padding: '14px',
                      marginBottom: '10px',
                      border: '1px solid #DFE1E6',
                      borderRadius: '8px',
                      background: '#F7F8F9',
                    }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns:
                          'repeat(auto-fit, minmax(180px, 1fr))',
                        gap: '10px',
                      }}
                    >
                      <div>
                        <label><strong>Equipment Code</strong></label>
                        <input
                          value={equipment.code}
                          onChange={(event) =>
                            updateEquipment(
                              index,
                              'code',
                              event.target.value
                            )
                          }
                          placeholder="e.g. Unit 01 / Vehicle 12"
                          style={{ ...fieldStyle, marginTop: '6px' }}
                        />
                      </div>

                      <div>
                        <label><strong>Status</strong></label>
                        <select
                          value={equipment.status}
                          onChange={(event) =>
                            updateEquipment(
                              index,
                              'status',
                              event.target.value
                            )
                          }
                          style={{ ...fieldStyle, marginTop: '6px' }}
                        >
                          <option value="Running">Running</option>
                          <option value="Breakdown">Breakdown</option>
                          <option value="Maintenance">Maintenance</option>
                          <option value="Restricted">Restricted</option>
                        </select>
                      </div>
                    </div>

                    <div style={{ marginTop: '10px' }}>
                      <label><strong>Note</strong></label>
                      <input
                        value={equipment.note}
                        onChange={(event) =>
                          updateEquipment(
                            index,
                            'note',
                            event.target.value
                          )
                        }
                        placeholder="Condition, restriction, repair status..."
                        style={{ ...fieldStyle, marginTop: '6px' }}
                      />
                    </div>

                    <div
                      style={{
                        marginTop: '12px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          gap: '8px',
                          alignItems: 'center',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(equipment.critical)}
                          onChange={(event) =>
                            updateEquipment(
                              index,
                              'critical',
                              event.target.checked
                            )
                          }
                        />
                        <strong>Critical</strong>
                      </label>

                      <button
                        type="button"
                        onClick={() => removeEquipment(index)}
                        style={{
                          padding: '7px 12px',
                          border: '1px solid #B3B9C4',
                          borderRadius: '6px',
                          background: '#FFFFFF',
                          color: '#AE2A19',
                          fontWeight: '600',
                          cursor: 'pointer',
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px',
              }}
            >
              <button
                type="button"
                onClick={handleCancel}
                disabled={saving || uploadingSafetyPhotoIndex !== null}
                style={{
                  padding: '10px 18px',
                  border: '1px solid #B3B9C4',
                  borderRadius: '6px',
                  background: '#FFFFFF',
                  color: '#172B4D',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving || uploadingSafetyPhotoIndex !== null}
                style={{
                  padding: '10px 18px',
                  border: 'none',
                  borderRadius: '6px',
                  background: '#0C66E4',
                  color: '#FFFFFF',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                {saving ? 'Saving...' : 'Save Handover'}
              </button>
            </div>
          </form>
        </div>
      )}

      {photoViewer && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={closePhotoViewer}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(9, 30, 66, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            style={{
              width: 'min(960px, 95vw)',
              maxHeight: '92vh',
              overflow: 'auto',
              padding: '14px',
              borderRadius: '10px',
              background: '#FFFFFF',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                marginBottom: '10px',
              }}
            >
              <strong>{photoViewer.name}</strong>
              <button
                type="button"
                onClick={closePhotoViewer}
                style={{
                  padding: '6px 10px',
                  border: '1px solid #B3B9C4',
                  borderRadius: '6px',
                  background: '#FFFFFF',
                  cursor: 'pointer',
                  fontWeight: '600',
                }}
              >
                Close
              </button>
            </div>

            <img
              src={photoViewer.url}
              alt={photoViewer.name}
              style={{
                width: '100%',
                maxHeight: '78vh',
                objectFit: 'contain',
                display: 'block',
                borderRadius: '8px',
                background: '#F1F2F4',
              }}
            />
          </div>
        </div>
      )}

      <div
            style={{
              border: '1px solid #DFE1E6',
              borderRadius: '12px',
              padding: '22px',
              background: '#FFFFFF',
              boxShadow: '0 1px 2px rgba(9, 30, 66, 0.08)',
            }}
          >
            <h2
              style={{
                marginTop: 0,
                marginBottom: '14px',
                fontSize: '20px',
                lineHeight: '1.25',
              }}
            >
              Recent Handovers
            </h2>

        <div
            style={{
              padding: '16px',
              marginBottom: '16px',
              border: '1px solid #DFE1E6',
              borderRadius: '10px',
              background: '#FAFBFC',
              boxSizing: 'border-box',
            }}
          >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '10px',
              alignItems: 'end',
            }}
          >
            <div>
              <label>
                <strong>Search</strong>
              </label>

              <input
                type="search"
                value={filterSearch}
                onChange={(event) =>
                  setFilterSearch(event.target.value)
                }
                placeholder="Person, action, equipment, note..."
                style={{
                  ...fieldStyle,
                  marginTop: '6px',
                }}
              />
            </div>

            <div>
              <label>
                <strong>State</strong>
              </label>

              <select
                value={filterState}
                onChange={(event) =>
                  setFilterState(event.target.value)
                }
                style={{
                  ...fieldStyle,
                  marginTop: '6px',
                }}
              >
                <option value="ALL">
                  All states
                </option>

                <option value="DRAFT">
                  Draft
                </option>

                <option value="AWAITING_ACCEPTANCE">
                  Awaiting Acceptance
                </option>

                <option value="ACCEPTED">
                  Accepted
                </option>
              </select>
            </div>

            <div>
              <label>
                <strong>Shift</strong>
              </label>

              <select
                value={filterShift}
                onChange={(event) =>
                  setFilterShift(event.target.value)
                }
                style={{
                  ...fieldStyle,
                  marginTop: '6px',
                }}
              >
                <option value="ALL">
                  All shifts
                </option>

                <option value="Day Shift">
                  {shiftLabel(
                    'Day Shift'
                  )}
                </option>

                <option value="Night Shift">
                  {shiftLabel(
                    'Night Shift'
                  )}
                </option>
              </select>
            </div>
          

            <div>
              <label>
                <strong>From Date</strong>
              </label>

              <input
                type="date"
                value={filterDateFrom}
                max={filterDateTo || undefined}
                onChange={(event) =>
                  setFilterDateFrom(event.target.value)
                }
                style={{
                  ...fieldStyle,
                  marginTop: '6px',
                }}
              />
            </div>

            <div>
              <label>
                <strong>To Date</strong>
              </label>

              <input
                type="date"
                value={filterDateTo}
                min={filterDateFrom || undefined}
                onChange={(event) =>
                  setFilterDateTo(event.target.value)
                }
                style={{
                  ...fieldStyle,
                  marginTop: '6px',
                }}
              />
            </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  minWidth: "min(260px, 100%)",
                }}
              >
                <label>
                  <strong>Period Presets</strong>
                </label>
                <div
                  style={{
                    display: "flex",
                    gap: "6px",
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => applyReportingDatePreset("today")}
                    style={reportingPresetButtonStyle}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => applyReportingDatePreset("last7")}
                    style={reportingPresetButtonStyle}
                  >
                    Last 7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => applyReportingDatePreset("month")}
                    style={reportingPresetButtonStyle}
                  >
                    This Month
                  </button>
                  <button
                    type="button"
                    onClick={() => applyReportingDatePreset("clear")}
                    disabled={!filterDateFrom && !filterDateTo}
                    style={{
                      ...reportingPresetButtonStyle,
                      opacity: !filterDateFrom && !filterDateTo ? 0.5 : 1,
                      cursor:
                        !filterDateFrom && !filterDateTo
                          ? "not-allowed"
                          : "pointer",
                    }}
                  >
                    Clear Period
                  </button>
                </div>
              </div>
          </div>

          <div
            style={{
              marginTop: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <input
                type="checkbox"
                checked={filterCriticalOnly}
                onChange={(event) =>
                  setFilterCriticalOnly(
                    event.target.checked
                  )
                }
              />

              <strong
                        style={{
                          color: filterCriticalOnly
                            ? '#AE2A19'
                            : '#172B4D',
                        }}
                      >
                        Critical only
                      </strong>
            </label>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  color: '#6B778C',
                  fontSize: '13px',
                }}
              >
                Showing {filteredHandovers.length} of {handovers.length}

                {activeFilterCount > 0
                  ? ' • ' +
                    activeFilterCount +
                    ' active filter' +
                    (
                      activeFilterCount === 1
                        ? ''
                        : 's'
                    )
                  : ''}
              </span>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={filteredHandovers.length === 0}
                style={{
                  padding: '8px 12px',
                  border: '1px solid #0C66E4',
                  borderRadius: '6px',
                  background:
                    filteredHandovers.length === 0
                      ? '#F1F2F4'
                      : '#0C66E4',
                  color:
                    filteredHandovers.length === 0
                      ? '#6B778C'
                      : '#FFFFFF',
                  fontWeight: '600',
                  cursor:
                    filteredHandovers.length === 0
                      ? 'not-allowed'
                      : 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Export Excel ({filteredHandovers.length})
              </button>

              <button
                type="button"
                onClick={clearHandoverFilters}
                disabled={
                  activeFilterCount === 0
                }
                style={{
                  padding: '8px 12px',
                  border:
                    '1px solid #B3B9C4',
                  borderRadius: '6px',
                  background: '#FFFFFF',
                  color: '#172B4D',
                  fontWeight: '600',

                  cursor:
                    activeFilterCount === 0
                      ? 'not-allowed'
                      : 'pointer',

                  opacity:
                    activeFilterCount === 0
                      ? 0.55
                      : 1,
                }}
              >
                Clear Filters
              </button>
            </div>
          </div>
        </div>

        {handovers.length === 0 ? (
          <div
            style={{
              padding: '32px',
              textAlign: 'center',
              background: '#F7F8F9',
              borderRadius: '8px',
              color: '#6B778C',
            }}
          >
            <strong>Welcome to ShiftBridge.</strong>
            <div
              style={{
                marginTop: "6px",
                color: "#6B778C",
                lineHeight: 1.5,
              }}
            >
              Set up your workspace and create the first handover in three steps.
            </div>
            <div
              style={{
                marginTop: "16px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: "12px",
                textAlign: "left",
              }}
            >
              <div
                style={{
                  padding: "14px",
                  border: "1px solid #DFE1E6",
                  borderRadius: "8px",
                  background: "#FFFFFF",
                }}
              >
                <strong>1. Configure your workspace</strong>
                <div
                  style={{
                    marginTop: "6px",
                    color: "#6B778C",
                    lineHeight: 1.45,
                  }}
                >
                  Open Settings to customize shift labels and operational status.
                </div>
              </div>
              <div
                style={{
                  padding: "14px",
                  border: "1px solid #DFE1E6",
                  borderRadius: "8px",
                  background: "#FFFFFF",
                }}
              >
                <strong>2. Create your first handover</strong>
                <div
                  style={{
                    marginTop: "6px",
                    color: "#6B778C",
                    lineHeight: 1.45,
                  }}
                >
                  Use New Handover to record actions, conditions, equipment, and supporting evidence.
                </div>
              </div>
              <div
                style={{
                  padding: "14px",
                  border: "1px solid #DFE1E6",
                  borderRadius: "8px",
                  background: "#FFFFFF",
                }}
              >
                <strong>3. Maintain shift continuity</strong>
                <div
                  style={{
                    marginTop: "6px",
                    color: "#6B778C",
                    lineHeight: 1.45,
                  }}
                >
                  Track outstanding actions and export operational records for follow-up and reporting.
                </div>
              </div>
            </div>
            <div
              style={{
                marginTop: "14px",
                color: "#6B778C",
                fontSize: "12px",
              }}
            >
              Start with Settings, then use New Handover when your workspace is ready.
            </div>
          </div>
        ) : filteredHandovers.length === 0 ? (
          <div
            style={{
              padding: '28px',
              textAlign: 'center',
              background: '#F7F8F9',
              borderRadius: '8px',
              color: '#6B778C',
            }}
          >
            <strong>
              No handovers match the current filters.
            </strong>

            <div style={{ marginTop: '6px' }}>
              Adjust the filters or clear them
              to show recent handovers.
            </div>
          </div>
        ) : (
          filteredHandovers.map((handover) => (
            <div
              key={handover.id}
              style={{
                padding: '18px',
                marginBottom: '12px',
                border: '1px solid #DFE1E6',
                borderRadius: '8px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    flexWrap: 'wrap',
                  }}
                >
                  <strong>
                    {shiftLabel(
                      handover.shift
                    )}
                  </strong>

                  <span style={getHandoverStateBadgeStyle(handover.state)}>
                    {handover.state || 'DRAFT'}
                  </span>
                </div>

                <span
                  style={{
                    color: '#626F86',
                    fontSize: '12px',
                    whiteSpace: 'nowrap',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  Handover Date: {getHandoverDateForDisplay(handover)} · Created: {new Date(handover.createdAt).toLocaleString()}
                </span>
              </div>

              {(handover.state || 'DRAFT') === 'DRAFT' && (
                <div style={{ marginTop: '12px' }}>
                  <button
                    type="button"
                    onClick={() => handleSubmitHandover(handover)}
                    disabled={submittingId === handover.id}
                    style={{
                      padding: '8px 12px',
                      border: 'none',
                      borderRadius: '6px',
                      background: '#0C66E4',
                      color: '#FFFFFF',
                      fontWeight: '600',
                      cursor:
                        submittingId === handover.id
                          ? 'not-allowed'
                          : 'pointer',
                      opacity:
                        submittingId === handover.id ? 0.65 : 1,
                    }}
                  >
                    {submittingId === handover.id
                      ? 'Submitting...'
                      : 'Submit Handover'}
                  </button>
                </div>
              )}

              {handover.state === 'AWAITING_ACCEPTANCE' && (
                <>
                  <div style={{ marginTop: '12px' }}>
                    <button
                      type="button"
                      onClick={() => handleAcceptHandover(handover)}
                      disabled={acceptingId === handover.id}
                      style={{
                        padding: '8px 12px',
                        border: 'none',
                        borderRadius: '6px',
                        background: '#1F845A',
                        color: '#FFFFFF',
                        fontWeight: '600',
                        cursor:
                          acceptingId === handover.id
                            ? 'not-allowed'
                            : 'pointer',
                        opacity:
                          acceptingId === handover.id ? 0.65 : 1,
                      }}
                    >
                      {acceptingId === handover.id
                        ? 'Accepting...'
                        : 'Accept Handover'}
                    </button>
                  </div>

                  <div
                    style={{
                      marginTop: '8px',
                      padding: '8px 10px',
                      border: '1px solid #B3B9C4',
                      borderRadius: '6px',
                      background: '#F7F8F9',
                      color: '#44546F',
                      fontSize: '12px',
                    }}
                  >
                    <strong>LOCKED AFTER SUBMIT</strong> — Record content and
                    actions are read-only while awaiting acceptance.
                  </div>
                </>
              )}

              {handover.state === 'ACCEPTED' && (
                <div
                  style={{
                    marginTop: '12px',
                    padding: '8px 10px',
                    border: '1px solid #B3B9C4',
                    borderRadius: '6px',
                    background: '#F7F8F9',
                    color: '#44546F',
                    fontSize: '12px',
                  }}
                >
                  <strong>ACCEPTED SNAPSHOT LOCKED</strong> — This handover is
                  preserved as a read-only record.
                </div>
              )}

              {(handover.submittedAt ||
                handover.acceptedAt) && (
                <div
                  style={{
                    marginTop: '10px',
                    marginBottom: '10px',
                    padding: '8px 10px',
                    background: '#F7F8F9',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#44546F',
                  }}
                >
                  <div
                    style={{
                      marginBottom: '4px',
                      fontWeight: '700',
                      color: '#172B4D',
                    }}
                  >
                    WORKFLOW HISTORY
                  </div>

                  {handover.submittedAt && (
                    <div>
                      <strong>Submitted:</strong>{' '}
                      {new Date(
                        handover.submittedAt
                      ).toLocaleString()}
                      {' • '}
                      <strong>By:</strong>{' '}
                      {actorLabel(handover.submittedBy)}
                    </div>
                  )}

                  {handover.acceptedAt && (
                    <div>
                      <strong>Accepted:</strong>{' '}
                      {new Date(
                        handover.acceptedAt
                      ).toLocaleString()}
                      {' • '}
                      <strong>By:</strong>{' '}
                      {actorLabel(handover.acceptedBy)}
                    </div>
                  )}
                </div>
              )}

              <p>
                <strong>Handover:</strong>{' '}
                {handover.outgoingPerson} → {handover.incomingPerson}
              </p>

              {handover.productionStatus && (
                <p>
                  <strong>Production / Operating Status:</strong>{' '}
                  {productionStatusLabel(
                    handover.productionStatus
                  )}
                  {handover.productionNote
                    ? ` — ${handover.productionNote}`
                    : ''}
                </p>
              )}

              {handover.operationalNotes && (
                <p>
                  <strong>Operational Notes:</strong>{' '}
                  {handover.operationalNotes}
                </p>
              )}

              {Array.isArray(handover.outstandingActions) &&
                handover.outstandingActions.length > 0 && (
                  <div style={{ marginTop: '12px' }}>
                    <strong>Outstanding Actions:</strong>

                    {handover.outstandingActions.map(
                      (action, index) => (
                        <div
                          key={index}
                          style={{
                            marginTop: '8px',
                            padding: '10px 12px',
                            borderRadius: '8px',
                            background: action.critical
                              ? '#FFF1F0'
                              : '#F7F8F9',
                            border: action.critical
                              ? '1px solid #FFD2CC'
                              : '1px solid #EBECF0',
                            borderLeft: action.critical
                              ? '4px solid #C9372C'
                              : '4px solid #DFE1E6',
                            boxSizing: 'border-box',
                          }}
                        >
                          <strong>
                            {action.title || 'Untitled Action'}
                          </strong>

                          {' — '}
                          {action.status}

                          {action.critical && (
                        <span style={criticalBadgeStyle}>
                          CRITICAL
                        </span>
                      )}

                          {action.owner && (
                            <>
                              {' — Owner: '}
                              {action.owner}
                            </>
                          )}

                          {action.description && (
                            <div
                              style={{
                                marginTop: '4px',
                                color: '#6B778C',
                              }}
                            >
                              {action.description}
                            </div>
                          )}

                          {action.status === 'Done' ? (
                            <>
                            <div
                              style={{
                                marginTop: '8px',
                                color: '#1F845A',
                                fontSize: '12px',
                                fontWeight: '700',
                              }}
                            >
                              ✓ DONE
                            </div>

                            {action.completedAt && (
                              <div
                                style={{
                                  marginTop: '4px',
                                  color: '#6B778C',
                                  fontSize: '11px',
                                }}
                              >
                                Completed:{' '}
                                {new Date(
                                  action.completedAt
                                ).toLocaleString()}
                                {' • '}
                                <strong>By:</strong>{' '}
                                {actorLabel(action.completedBy)}
                              </div>
                            )}
                            </>
                          ) : ["DRAFT", "ACCEPTED"].includes(handover.state || "DRAFT") ? (
                            <div style={{ marginTop: '8px' }}>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCompleteAction(
                                    handover,
                                    index
                                  )
                                }
                                disabled={
                                  completingActionKey ===
                                  handover.id + ':' + index
                                }
                                style={{
                                  padding: '7px 11px',
                                  border:
                                    '1px solid #1F845A',
                                  borderRadius: '6px',
                                  background: '#FFFFFF',
                                  color: '#1F845A',
                                  fontWeight: '600',
                                  cursor:
                                    completingActionKey ===
                                    handover.id + ':' + index
                                      ? 'not-allowed'
                                      : 'pointer',
                                  opacity:
                                    completingActionKey ===
                                    handover.id + ':' + index
                                      ? 0.65
                                      : 1,
                                }}
                              >
                                {completingActionKey ===
                                handover.id + ':' + index
                                  ? 'Completing...'
                                  : 'Mark Done'}
                              </button>
                            </div>
                          ) : null}
                        </div>
                      )
                    )}
                  </div>
                )}

              {!Array.isArray(handover.outstandingActions) &&
                handover.outstandingItems && (
                  <p>
                    <strong>Outstanding:</strong>{' '}
                    {handover.outstandingItems}
                  </p>
                )}

              {Array.isArray(handover.safetyConditions) &&
                handover.safetyConditions.length > 0 && (
                  <div style={{ marginTop: '12px' }}>
                    <strong>Safety / Site Conditions:</strong>

                    {handover.safetyConditions.map(
                      (condition, index) => (
                        <div
                          key={index}
                          style={{
                            marginTop: '8px',
                            padding: '10px 12px',
                            borderRadius: '8px',
                            background: condition.critical
                              ? '#FFF1F0'
                              : '#F7F8F9',
                            border: condition.critical
                              ? '1px solid #FFD2CC'
                              : '1px solid #EBECF0',
                            borderLeft: condition.critical
                              ? '4px solid #C9372C'
                              : '4px solid #DFE1E6',
                            boxSizing: 'border-box',
                          }}
                        >
                          <strong>{condition.category}</strong>

                          {condition.location && (
                            <>
                              {' — '}
                              {condition.location}
                            </>
                          )}

                          {condition.critical && (
                        <span style={criticalBadgeStyle}>
                          CRITICAL
                        </span>
                      )}

                          {condition.note && (
                            <div
                              style={{
                                marginTop: '4px',
                                color: '#6B778C',
                              }}
                            >
                              {condition.note}
                            </div>
                          )}

                          {Array.isArray(condition.photos) &&
                            condition.photos.length > 0 && (
                              <div
                                style={{
                                  marginTop: '8px',
                                  display: 'flex',
                                  gap: '8px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                {condition.photos.map((photo, photoIndex) => (
                                  <button
                                    key={photo.key || photoIndex}
                                    type="button"
                                    onClick={() => handleViewSafetyPhoto(photo)}
                                    style={{
                                      padding: '6px 10px',
                                      border: '1px solid #0C66E4',
                                      borderRadius: '6px',
                                      background: '#FFFFFF',
                                      color: '#0C66E4',
                                      cursor: 'pointer',
                                      fontWeight: '600',
                                    }}
                                  >
                                    View Photo {photoIndex + 1}
                                  </button>
                                ))}
                              </div>
                            )}
                        </div>
                      )
                    )}
                  </div>
                )}

              {!Array.isArray(handover.safetyConditions) &&
                handover.criticalAlerts && (
                  <p>
                    <strong>Critical / Safety:</strong>{' '}
                    {handover.criticalAlerts}
                  </p>
                )}

              {Array.isArray(handover.equipment) &&
                handover.equipment.length > 0 && (
                  <div style={{ marginTop: '12px' }}>
                    <strong>Equipment:</strong>

                    {handover.equipment.map((equipment, index) => (
                      <div
                        key={index}
                        style={{
                          marginTop: '8px',
                            padding: '10px 12px',
                            borderRadius: '8px',
                            background: equipment.critical
                              ? '#FFF1F0'
                              : '#F7F8F9',
                            border: equipment.critical
                              ? '1px solid #FFD2CC'
                              : '1px solid #EBECF0',
                            borderLeft: equipment.critical
                              ? '4px solid #C9372C'
                              : '4px solid #DFE1E6',
                            boxSizing: 'border-box',
                        }}
                      >
                        <strong>
                          {equipment.code || 'Unnamed Equipment'}
                        </strong>
                        {' — '}
                        {equipment.status}

                        {equipment.critical && (
                        <span style={criticalBadgeStyle}>
                          CRITICAL
                        </span>
                      )}

                        {equipment.note && (
                          <div
                            style={{
                              marginTop: '4px',
                              color: '#6B778C',
                            }}
                          >
                            {equipment.note}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

              {!Array.isArray(handover.equipment) &&
                handover.equipmentIssues && (
                  <p>
                    <strong>Equipment:</strong>{' '}
                    {handover.equipmentIssues}
                  </p>
                )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default App;
