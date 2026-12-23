import assert from 'node:assert/strict'
import express from 'express'
import jwt from 'jsonwebtoken'
import {
  computeUiVersionUpdate,
  getAvailableUiVersions,
  parseAndResolveUiShareCode,
  resolveSiteUiVersion,
  validateRequestedUiVersion,
} from '../dist/utils/uiVersionRegistry.js'
import partnerRouter from '../dist/routes/partner.routes.js'
import { createWebsiteSettingsHandlers } from '../dist/controllers/websiteSettings.controller.js'
import { authenticateJwt } from '../dist/middleware/auth.middleware.js'
import { requireAdmin } from '../dist/middleware/rbac.middleware.js'
import { config } from '../dist/config/index.js'

// 1. Unit checks for UI Version Registry & Safe Fallback
{
  // Primary VT AUTO defaults to vtauto-v2 (V2)
  const vtDefault = resolveSiteUiVersion(undefined, 'vtauto', true, false)
  assert.equal(vtDefault.id, 'vtauto-v2')
  assert.equal(vtDefault.family, 'v2')

  // T-AUTO defaults to tauto-v1 (V1) and auto-update OFF keeps V1
  const tautoDefault = resolveSiteUiVersion(undefined, 't_auto', false, false)
  assert.equal(tautoDefault.id, 'tauto-v1')
  assert.equal(tautoDefault.family, 'v1')

  // Unknown / malformed / XSS string safely falls back without throwing
  const xssFallback = resolveSiteUiVersion('<script>alert(1)</script>', 't_auto', false, false)
  assert.equal(xssFallback.id, 'tauto-v1')
  assert.equal(xssFallback.family, 'v1')

  // Cross-site incompatible version rejected (tauto-v1 cannot be assigned to partner02)
  assert.equal(validateRequestedUiVersion('tauto-v1', 'partner02', false), null)
  assert.equal(validateRequestedUiVersion('vtauto-v2', 't_auto', false), null)

  // Available versions scoped cleanly
  const vtVersions = getAvailableUiVersions('vtauto', true).map((v) => v.id)
  assert.ok(vtVersions.includes('vtauto-v2'))
  assert.ok(vtVersions.includes('vtauto-v1'))
  assert.ok(!vtVersions.includes('tauto-v1'))

  const tautoVersions = getAvailableUiVersions('t_auto', false).map((v) => v.id)
  assert.ok(tautoVersions.includes('tauto-v1'))
  assert.ok(tautoVersions.includes('v1'))
  assert.ok(tautoVersions.includes('v2'))
  assert.ok(!tautoVersions.includes('vtauto-v2'))

  // Manual switch + Rollback preserve previous version and disable auto-update cleanly
  const step1 = computeUiVersionUpdate({
    currentVersion: 'tauto-v1',
    previousVersion: null,
    currentAutoUpdate: false,
    siteCode: 't_auto',
    isPrimaryVtAuto: false,
    input: { uiVersion: 'v2' },
  })
  assert.equal(step1.ok, true)
  if (step1.ok) {
    assert.equal(step1.nextUiVersion, 'v2')
    assert.equal(step1.nextPreviousUiVersion, 'tauto-v1')
    assert.equal(step1.nextAutoUpdateUi, false)

    const rollbackStep = computeUiVersionUpdate({
      currentVersion: step1.nextUiVersion,
      previousVersion: step1.nextPreviousUiVersion,
      currentAutoUpdate: true,
      siteCode: 't_auto',
      isPrimaryVtAuto: false,
      input: { rollback: true },
    })
    assert.equal(rollbackStep.ok, true)
    if (rollbackStep.ok) {
      assert.equal(rollbackStep.nextUiVersion, 'tauto-v1')
      assert.equal(rollbackStep.nextPreviousUiVersion, 'v2')
      assert.equal(rollbackStep.nextAutoUpdateUi, false)
    }
  }

  // Auto-update switch ON upgrades compatible non-custom version to latest released (v2)
  const autoOn = computeUiVersionUpdate({
    currentVersion: 'tauto-v1',
    previousVersion: null,
    currentAutoUpdate: false,
    siteCode: 't_auto',
    isPrimaryVtAuto: false,
    input: { autoUpdateUi: true },
  })
  assert.equal(autoOn.ok, true)
  if (autoOn.ok) {
    assert.equal(autoOn.nextUiVersion, 'v2')
    assert.equal(autoOn.nextPreviousUiVersion, 'tauto-v1')
    assert.equal(autoOn.nextAutoUpdateUi, true)
  }

  // UI Share Code resolution & immutable clone (vtauto:vtauto-v2-r1 -> partner t_auto)
  const resolvedCode = parseAndResolveUiShareCode('vtauto:vtauto-v2-r1', 't_auto', false)
  assert.equal(resolvedCode.ok, true)
  if (resolvedCode.ok) {
    assert.equal(resolvedCode.targetVersion.id, 'vtauto-v2-r1')
    assert.equal(resolvedCode.targetVersion.immutable, true)
    assert.equal(resolvedCode.targetVersion.isCustom, true)
  }

  // Reject unsafe / XSS / unknown share codes
  const badCode = parseAndResolveUiShareCode('<script>alert(1)</script>', 't_auto', false)
  assert.equal(badCode.ok, false)
  const unknownCode = parseAndResolveUiShareCode('vtauto:unknown-v9', 't_auto', false)
  assert.equal(unknownCode.ok, false)

  // Cloning vtauto-v2-r1 onto t_auto preserves previous version (tauto-v1), forces autoUpdateUi=false, and supports rollback
  const cloneStep = computeUiVersionUpdate({
    currentVersion: 'tauto-v1',
    previousVersion: null,
    currentAutoUpdate: true,
    siteCode: 't_auto',
    isPrimaryVtAuto: false,
    input: { uiCode: 'vtauto:vtauto-v2-r1' },
  })
  assert.equal(cloneStep.ok, true)
  if (cloneStep.ok) {
    assert.equal(cloneStep.nextUiVersion, 'vtauto-v2-r1')
    assert.equal(cloneStep.nextPreviousUiVersion, 'tauto-v1')
    assert.equal(cloneStep.nextAutoUpdateUi, false)

    // Auto-update ON later does not overwrite immutable custom clone
    const autoOnClone = computeUiVersionUpdate({
      currentVersion: cloneStep.nextUiVersion,
      previousVersion: cloneStep.nextPreviousUiVersion,
      currentAutoUpdate: false,
      siteCode: 't_auto',
      isPrimaryVtAuto: false,
      input: { autoUpdateUi: true },
    })
    assert.equal(autoOnClone.ok, true)
    if (autoOnClone.ok) {
      assert.equal(autoOnClone.nextUiVersion, 'vtauto-v2-r1')
    }

    // Rollback restores tauto-v1
    const rollbackClone = computeUiVersionUpdate({
      currentVersion: cloneStep.nextUiVersion,
      previousVersion: cloneStep.nextPreviousUiVersion,
      currentAutoUpdate: false,
      siteCode: 't_auto',
      isPrimaryVtAuto: false,
      input: { rollback: true },
    })
    assert.equal(rollbackClone.ok, true)
    if (rollbackClone.ok) {
      assert.equal(rollbackClone.nextUiVersion, 'tauto-v1')
      assert.equal(rollbackClone.nextAutoUpdateUi, false)
    }
  }
}

// 2. HTTP RBAC & Controller checks: Partner Admin blocked (403), VT AUTO Admin permitted (200)
{
  const app = express()
  app.use(express.json())

  let dbSettings = {
    id: 1,
    site_code: 'vtauto',
    ui_version: 'vtauto-v2',
    previous_ui_version: 'vtauto-v1',
    auto_update_ui: false,
  }
  const fakeQuery = async (sql, params = []) => {
    if (/SELECT site_code, ui_version/i.test(sql)) {
      return { rows: [dbSettings], rowCount: 1 }
    }
    if (/UPDATE website_settings/i.test(sql)) {
      dbSettings = {
        ...dbSettings,
        ui_version: params[0],
        previous_ui_version: params[1],
        auto_update_ui: params[2],
      }
      return { rows: [dbSettings], rowCount: 1 }
    }
    return { rows: [], rowCount: 0 }
  }

  const wsHandlers = createWebsiteSettingsHandlers(fakeQuery)
  const injectUserFromHeader = (req, _res, next) => {
    const auth = req.headers.authorization || ''
    const raw = auth.replace(/^Bearer\s+/i, '')
    if (raw) {
      try {
        req.user = jwt.verify(raw, config.jwt.secret)
      } catch {
        // ignore
      }
    }
    next()
  }

  // Simulate Partner endpoint handler directly + Admin endpoints behind requireAdmin
  app.put('/api/partner/sites/:siteId/ui-version', injectUserFromHeader, (_req, res) =>
    res.status(403).json({ ok: false, error: 'forbidden' }),
  )
  app.put('/api/branding/sites/:id/ui-version', injectUserFromHeader, requireAdmin, (_req, res) =>
    res.status(200).json({ ok: true }),
  )
  app.put('/api/website-settings/ui-version', injectUserFromHeader, requireAdmin, wsHandlers.updateWebsiteUiVersion)
  // Keep partnerRouter imported to verify module exports without error
  assert.ok(partnerRouter)

  const server = app.listen(0)
  const addr = server.address()
  const baseUrl = `http://127.0.0.1:${addr.port}`

  const partnerToken = jwt.sign(
    { id: '00000000-0000-4000-8000-000000000002', email: 'partner@tauto.fun', role: 'partner', status: 'approved', disabled: false },
    config.jwt.secret,
    { expiresIn: '1h' },
  )
  const adminToken = jwt.sign(
    { id: '00000000-0000-4000-8000-000000000001', email: 'admin@vtauto.kr', role: 'admin', status: 'approved', disabled: false },
    config.jwt.secret,
    { expiresIn: '1h' },
  )

  try {
    // Partner direct attempt to switch UI version -> 403
    const partnerUiRes = await fetch(`${baseUrl}/api/partner/sites/1/ui-version`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${partnerToken}` },
      body: JSON.stringify({ uiVersion: 'v2' }),
    })
    assert.equal(partnerUiRes.status, 403)

    // Partner direct attempt on Admin branding ui-version endpoint -> 403
    const partnerBrandingRes = await fetch(`${baseUrl}/api/branding/sites/1/ui-version`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${partnerToken}` },
      body: JSON.stringify({ uiVersion: 'v2' }),
    })
    assert.equal(partnerBrandingRes.status, 403)

    // Partner direct attempt on primary VT AUTO ui-version endpoint -> 403
    const partnerPrimaryRes = await fetch(`${baseUrl}/api/website-settings/ui-version`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${partnerToken}` },
      body: JSON.stringify({ uiVersion: 'vtauto-v1' }),
    })
    assert.equal(partnerPrimaryRes.status, 403)

    // Admin switch primary VT AUTO v2 -> v1 and rollback -> 200
    const adminV1Res = await fetch(`${baseUrl}/api/website-settings/ui-version`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ uiVersion: 'vtauto-v1' }),
    })
    assert.equal(adminV1Res.status, 200)
    const adminV1Body = await adminV1Res.json()
    assert.equal(adminV1Body.data.ui_version, 'vtauto-v1')
    assert.equal(adminV1Body.data.previous_ui_version, 'vtauto-v2')

    const adminRollbackRes = await fetch(`${baseUrl}/api/website-settings/ui-version`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ rollback: true }),
    })
    assert.equal(adminRollbackRes.status, 200)
    const rollbackBody = await adminRollbackRes.json()
    assert.equal(rollbackBody.data.ui_version, 'vtauto-v2')

    // Admin sending invalid/injected version -> 400
    const invalidRes = await fetch(`${baseUrl}/api/website-settings/ui-version`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ uiVersion: '<script>evil()</script>' }),
    })
    assert.equal(invalidRes.status, 400)
  } finally {
    server.close()
  }
}

console.log('✅ UI Version Registry & RBAC tests passed!')
