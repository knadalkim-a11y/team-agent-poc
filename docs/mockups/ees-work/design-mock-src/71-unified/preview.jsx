import React from 'react'
import { createRoot } from 'react-dom/client'
import { Confirmations, useConfirmation as useAsk } from '@app/Confirmation'
import { Workspace, useWork, Modal, useMedia, useSize } from '@app/shared.jsx'
import { indexGraph } from '@app/model.js'
import Guide from '@app/Guide.jsx'
import Tools from '@app/Tools.jsx'
import Records from '@app/Records.jsx'
import Atlas from '@app/Atlas.jsx'
import Studio from '@app/Studio.jsx'
import ToolForm from '@app/ToolForm.jsx'
import Perform from '@app/Perform.jsx'
import Finder from '@app/Finder.jsx'
import { Map as MapIcon, PanelsTopLeft, History, Braces } from 'lucide-react'
import logo from '@app/logo.svg'
import { sample, example, bridge } from './offline.mjs'
import { withRegistered } from './registry.mjs'
import { workModel } from './model.mjs'
import { projectionLayout } from './layout.mjs'
import { createInterface } from './interface.jsx'

const Brand = () => (
  <span className="identity">
    <img src={logo} alt="" width={30} height={30} />
    EES Workflow
  </span>
)
const identity = {
  name: '김서윤',
  assigned: ['EMS'],
  manage: ['EMS', 'APC'],
  view: ['EMS', 'APC', 'FDC'],
}
const model = workModel(example, indexGraph, sample, bridge, identity)
const makeModel = (registry, catalog) =>
  registry.length
    ? workModel(withRegistered(example, registry, catalog), indexGraph, sample, bridge, identity)
    : model
const ui = createInterface({
  makeModel,
  React,
  menus: [
    ['map', '업무 지도', MapIcon],
    ['guide', '업무 절차', PanelsTopLeft],
    ['records', '실행 기록', History],
    ['tools', '도구', Braces],
  ],
  Workspace,
  useWork,
  Modal,
  Finder,
  pages: { map: Atlas, guide: Guide, records: Records, tools: Tools },
  Studio,
  ToolForm,
  Perform,
  useAsk,
  useMedia,
  useSize,
  Brand,
  model,
  arrange: projectionLayout,
  identity,
})
createRoot(document.getElementById('root')).render(
  <ui.Boundary>
    <Confirmations>
      <ui.Work />
    </Confirmations>
  </ui.Boundary>,
)
