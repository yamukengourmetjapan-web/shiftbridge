import { Route } from 'react-router-dom'
import PublicLayout from '../features/public/PublicLayout'
import {
  AboutPage,
  BestPracticesPage,
  ExcelVsDigitalPage,
  HomePage,
  ManufacturingChecklistPage,
  ManufacturingPage,
  MiningPage,
  NotFoundPage,
  ReadinessScorePage,
  SecurityPage,
  SoftwarePage,
  TemplatePage,
} from '../features/public/PublicPages'

export function createPublicRouteTree() {
  return (
    <Route element={<PublicLayout />}>
      <Route index element={<HomePage />} />

      <Route
        path="shift-handover-software"
        element={<SoftwarePage />}
      />

      <Route
        path="industries/mining"
        element={<MiningPage />}
      />

      <Route
        path="industries/manufacturing"
        element={<ManufacturingPage />}
      />

      <Route
        path="templates/manufacturing-shift-handover-checklist"
        element={<ManufacturingChecklistPage />}
      />

      <Route
        path="templates/shift-handover-template"
        element={<TemplatePage />}
      />

      <Route
        path="guides/shift-handover-best-practices"
        element={<BestPracticesPage />}
      />

      <Route
        path="guides/excel-vs-digital-shift-handover"
        element={<ExcelVsDigitalPage />}
      />

      <Route
        path="tools/shift-handover-readiness-score"
        element={<ReadinessScorePage />}
      />

      <Route path="security" element={<SecurityPage />} />
      <Route path="about" element={<AboutPage />} />

      <Route path="*" element={<NotFoundPage />} />
    </Route>
  )
}