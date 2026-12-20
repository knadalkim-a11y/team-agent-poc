import { ToolHub } from './studio.jsx'
import { ExampleButton } from './examples.jsx'
import { useGsop, entry } from './state.jsx'
import { Editor, Outline } from './editor.jsx'
import { Dialogs, RunLink } from './dialogs.jsx'
export function createInterface({
  React,
  menus,
  Workspace,
  useWork,
  Modal,
  Finder,
  pages,
  Studio,
  ToolForm,
  Perform,
  useAsk,
  useMedia,
  useSize,
  Brand,
  model,
  makeModel,
  arrange,
  identity,
}) {
  const {
    createElement: h,
    Fragment: Frag,
    useEffect: effect,
    useState: state,
    useMemo: memo,
    useRef: ref,
    useLayoutEffect: layout,
  } = React
  const div = (className, ...children) => h('div', { className }, ...children)
  const span = (className, ...children) => h('span', { className }, ...children)
  const b = (...kids) => h('strong', null, ...kids)
  const small = (...kids) => h('small', null, ...kids)
  const btn = (className, onClick, ...kids) =>
    h('button', { className, type: 'button', onClick }, ...kids)
  const rule = () => span('rule')
  const grow = () => span('grow')
  const paths = {
    filter: 'M4 6h6m4 0h6M4 12h11m4 0h1M4 18h2m4 0h10M10 4v4m5 2v4M7 16v4',
    screen: 'M5 4h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM12 18v3m-4 0h8',
    stack: 'm12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
    work: 'M5 5h4m6 0h4q1 0 1 2v12q0 2-2 2H6q-2 0-2-2V7q0-2 1-2Zm4-2h6v4H9Zm-1 11 3 3 5-6',
    tool: 'M8 3H6q-1 0-1 2v4q0 3-3 3 3 0 3 3v4q0 2 1 2h2m8-18h2q1 0 1 2v4q0 3 3 3-3 0-3 3v4q0 2-1 2h-2',
    graph:
      'M6 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm17 4a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM12 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM6 6l11 2m-5 9 6-6M4 8l4 8',
    time: 'M3 5v5h5M3 10a9 9 0 1 1 2 8M12 6v6l4 2',
    star: 'm12 2.6 3.1 6.1 6.8 1-4.95 4.8 1.2 6.7-6.15-3.3-6.15 3.3 1.2-6.7-4.95-4.8 6.8-1Z',
    doc: 'M6 3h9l4 4v14H5V3Zm8 0v5h5M8 12h8m-8 4h6',
    fold: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm5 0v16',
    menu: 'M4 6h16M4 12h16M4 18h16',
    search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 5 5',
    reset: 'M3 6v5h5M3.5 10a8.5 8.5 0 1 1 2 8',
    fit: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
    target:
      'M2 12h4m12 0h4M12 2v4m0 12v4M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-6.2 0a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0Z',
    list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
    flow: 'M3 4h7v5H3Zm11 11h7v5h-7ZM6 9v7q0 2 2 2h6M14 6h4v5',
    book: 'M12 6C9 4 5 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-3-1-7-1-10 1Zm0 0v14',
    warn: 'M10 4Q12 1 14 4l8 14q1 3-2 3H4q-3 0-2-3Zm2 5v5m0 3v.3',
    lift: 'M6 9V6a3 3 0 1 1 6 0v12m6-9V6a3 3 0 0 0-6 0M9 19l3 3 3-3',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    close: 'm6 6 12 12M18 6 6 18',
    up: 'm6 15 6-6 6 6',
    down: 'm6 9 6 6 6-6',
    right: 'm9 6 6 6-6 6',
    left: 'm15 6-6 6 6 6',
    check: 'm5 12 5 5L20 6',
    help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4 2.8q-1 .45-1 2.3M12 17h.01',
    grid: 'M4 4h6v6H4Zm10 0h6v6h-6ZM4 14h6v6H4Zm10 0h6v6h-6Z',
    link: 'M9 7H7a5 5 0 0 0 0 10h2m6-10h2a5 5 0 0 1 0 10h-2m-7-5h8',
    repair: 'M20 6a6 6 0 0 1-7 8l-7 7a2.5 2.5 0 0 1-3-3l7-7a6 6 0 0 1 8-8l-4 4 3 3Z',
    signal: 'M2 12h5l3-8 4 16 3-8h5',
    bars: 'M5 19V9m7 10V4m7 15v-7',
    repeat: 'm17 3 3 3-3 3M4 10V8q0-2 2-2h13M7 21l-3-3 3-3m13-1v2q0 2-2 2H5',
    date: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Zm3-3v6m8-6v6M3 11h18m-13 5 2 2 5-5',
  }
  function icon(name, size = 17, filled = false) {
    return h(
      'svg',
      {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        stroke: 'currentColor',
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        fill: filled ? 'currentColor' : 'none',
        'aria-hidden': true,
      },
      h('path', { d: paths[name] || paths.work }),
    )
  }
  const ib = (name, label, onClick, opts = {}) =>
    h(
      'button',
      { type: 'button', className: 'icon kicon', onClick, title: label, 'aria-label': label, ...opts },
      icon(name, 17),
    )
  const action = (name, label, onClick, css = 'btn', props = {}) =>
    h('button', { className: css, type: 'button', onClick, ...props }, name && icon(name, 16), label)
  const jobGlyph = {
    shift: 'work',
    regular: 'date',
    incident: 'warn',
    work004: 'doc',
    work005: 'time',
    work006: 'repeat',
    work007: 'reset',
    transfer: 'flow',
    anomaly: 'signal',
    analysis: 'search',
    work195: 'bars',
    work198: 'filter',
    work098: 'work',
    work099: 'warn',
    work101: 'book',
  }
  const heading = (title, extra) => div('k-line k-heading', h('h3', null, title), grow(), extra)
  const tag = (p) => span('k-cat k-' + p.category, span('k-pip'), model.kind[p.category])
  const countword = (scope) => (scope.length === 3 ? '전체 시스템' : scope.join(' · '))
  function searchInput(value, set, placeholder, props = {}) {
    return div(
      'k-find',
      icon('search', 16),
      h('input', {
        value,
        onChange: (e) => set(e.target.value),
        'aria-label': placeholder,
        placeholder,
        ...props,
      }),
      value ? ib('close', '검색어 지우기', () => set('')) : null,
    )
  }
  function remember(scope) {
    let saved = false
    try {
      window.localStorage.setItem('ees.workflow.71.systems', JSON.stringify(scope))
      saved = true
    } catch {}
    return saved
  }
  function preference() {
    try {
      return model.canonical(JSON.parse(window.localStorage.getItem('ees.workflow.71.systems')))
    } catch {
      return model.canonical()
    }
  }
  function Picker({ app }) {
    const [draft, set] = state(app.route.scope),
      [search, query] = state(''),
      [save, keep] = state(false)
    const names = app.model.systems.filter((x) =>
      (x.id + ' ' + x.title).toLowerCase().includes(search.toLowerCase().trim()),
    )
    const toggle = (s) =>
      set(model.norm(draft.includes(s) ? draft.filter((n) => n !== s) : [...draft, s]))
    const qty = app.model.systems.filter((g) => draft.includes(g.id)).reduce((n, g) => n + g.count, 0)
    const same = model.same(draft, app.defaultScope)
    const submit = () => {
      if (draft.length) app.apply(draft, save && !same)
    }
    return h(
      Modal,
      { title: '시스템 선택', close: () => app.panel(''), className: 'k-scope-modal' },
      h(
        'section',
        {
          className: 'k-choose',
          onKeyDown: (e) => {
            if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') {
              e.preventDefault()
              if (names.length === 1) {
                toggle(names[0].id)
                query('')
              } else submit()
            }
          },
        },
        searchInput(search, query, '시스템 코드 또는 이름 검색', { autoFocus: true }),
        div(
          'k-line k-presets',
          action(
            'target',
            '내 담당 시스템',
            () => {
              set(model.assigned)
              query('')
            },
            'k-link',
            { 'aria-pressed': model.same(draft, model.assigned) },
          ),
          action(
            null,
            '전체 선택',
            () => {
              set(model.visible)
              query('')
            },
            'k-link',
            { 'aria-pressed': model.same(draft, model.visible) },
          ),
          grow(),
          btn('k-text', () => set([]), '선택 해제'),
        ),
        div(
          'k-options',
          names.map(({ id, title, count }) =>
            h(
              'div',
              { key: id, className: 'k-choice ' + (draft.includes(id) ? 'is-chosen' : '') },
              h(
                'label',
                null,
                h('input', {
                  type: 'checkbox',
                  checked: draft.includes(id),
                  onChange: () => toggle(id),
                  'aria-label':
                    id +
                    ' ' +
                    title +
                    (model.assigned.includes(id)
                      ? ' 내 담당'
                      : !identity.manage.includes(id)
                        ? ' 조회 전용'
                        : ''),
                }),
                div(
                  'k-optionName',
                  div(
                    'k-line',
                    b(id),
                    model.assigned.includes(id)
                      ? span('k-my', '내 담당')
                      : !identity.manage.includes(id) && span('k-viewonly', '조회 전용'),
                  ),
                  small(title),
                ),
                grow(),
                small('절차 ', count, '개'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  title: id + '만 선택',
                  'aria-label': id + ' 단독 선택',
                  onClick: () => set([id]),
                },
                '단독 선택',
              ),
            ),
          ),
          !names.length &&
            div(
              'k-empty',
              '일치하는 시스템이 없습니다.',
              btn('k-link', () => query(''), '검색 지우기'),
            ),
        ),
        div(
          'k-save',
          h(
            'label',
            null,
            h('input', {
              type: 'checkbox',
              checked: save || same,
              disabled: same || !draft.length,
              onChange: (e) => keep(e.target.checked),
            }),
            '이 선택을 기본으로 사용',
          ),
          small('현재 기본값 ', countword(app.defaultScope)),
        ),
        div(
          'k-footer',
          h(
            'span',
            { 'aria-live': 'polite' },
            draft.length ? draft.length + '개 시스템 · 절차 ' + qty + '개' : '시스템을 선택하세요',
          ),
          grow(),
          btn('btn', () => app.panel(''), '취소'),
          action(null, '적용', submit, 'btn primary', { disabled: !draft.length }),
        ),
      ),
    )
  }
  function ScopeButton({ app, mini = false }) {
    const a = app.route.scope,
      label = countword(a)
    return h(
      'button',
      {
        type: 'button',
        className: 'k-scope' + (mini ? ' k-mini' : ''),
        title: '시스템 선택 · ' + a.join(', '),
        'aria-haspopup': 'dialog',
        'aria-expanded': app.overlay === 'scope',
        onClick: () => app.panel('scope'),
      },
      span('k-assist', '시스템 선택 '),
      span('k-scopeMark', icon(a.length > 1 ? 'stack' : 'screen', mini ? 16 : 19)),
      div(
        'k-scopeLabel',
        b(label),
        !mini &&
          small(
            a.length === 1
              ? model.descriptions[a[0]]
              : a.length === 3
                ? 'EMS · APC · FDC'
                : '선택한 시스템 ' + a.length + '개',
          ),
      ),
      icon('down', 15),
    )
  }
  function Favorites({ app }) {
    const pins = app.pins
      .map((id) => {
        const api = id.startsWith('api:'),
          obj = api ? app.data.toolById.get(id.slice(4)) : app.data.byId.get(id.slice(5))
        if (!obj) return null
        return h(
          'button',
          {
            type: 'button',
            key: id,
            className: 'k-saved',
            onClick: () => (api ? app.tools(obj) : app.guide(obj)),
          },
          icon(api ? 'tool' : 'work', 15),
          span('ell', obj.name),
        )
      })
      .filter(Boolean)
    const recent = app.recent.map((id) => app.data.byId.get(id)).filter(Boolean)
    const [hide, fold] = state(false)
    return h(
      Frag,
      null,
      div(
        'k-group',
        h(
          'button',
          { className: 'k-grtitle', type: 'button', onClick: () => fold(!hide), 'aria-expanded': !hide },
          icon('star', 14),
          '즐겨찾기',
          grow(),
          icon(hide ? 'right' : 'down', 14),
        ),
        !hide && (pins.length ? pins : small('등록한 즐겨찾기가 없습니다.')),
      ),
      !!recent.length &&
        div(
          'k-group',
          div('k-grtitle', icon('time', 14), '최근 본 절차'),
          recent.map((p) =>
            h(
              'button',
              { type: 'button', key: p.id, className: 'k-saved', onClick: () => app.guide(p) },
              span('k-pip k-' + p.category),
              span('ell', p.name),
            ),
          ),
        ),
    )
  }
  function Sidebar({ app }) {
    const open = app.data.runs.filter((r) => !['completed', 'cancelled'].includes(r.status)).length
    return h(
      'aside',
      { className: 'k-rail', 'aria-label': '워크스페이스' },
      div(
        'k-brand',
        h(
          'button',
          { type: 'button', 'aria-label': 'EES Workflow 업무 지도 홈', onClick: () => app.home('map') },
          h(Brand),
        ),
        grow(),
        ib(app.narrow ? 'close' : 'fold', app.narrow ? '메뉴 닫기' : '메뉴 접기', app.toggleNav),
      ),
      h(ScopeButton, { app }),
      div(
        'k-scroll',
        h(
          'nav',
          { 'aria-label': '주 메뉴' },
          menus.map(([key, title, Mark]) =>
            h(
              'button',
              {
                key,
                type: 'button',
                className: 'k-nav',
                'data-space': key,
                'aria-current': app.active[0] === key ? 'page' : undefined,
                onClick: () => app.home(key),
              },
              key === 'map' ? icon('graph', 18) : h(Mark, { size: 18 }),
              title,
              grow(),
              key === 'records' && open > 0 && span('k-num', open),
            ),
          ),
        ),
        app.action?.kind === 'gsop' ? h(Outline, { app }) : h(Favorites, { app }),
      ),
      div(
        'k-last',
        btn('k-saved', () => app.panel('help'), icon('help', 16), '시안 안내 · 단축키'),
        div(
          'k-line k-person',
          span('k-personMark', identity.name.charAt(0)),
          div('', b(identity.name), small('담당 시스템 · ' + model.assigned.join(' · '))),
        ),
        small('71번 시안 · 사내 저장·실행 안 됨'),
      ),
    )
  }
  function Header({ tabs, children, title }) {
    const app = useWork()
    const current = app.active[0],
      label = title || app.active[1],
      grid = current === 'map' && !!tabs
    const activeApi = current === 'tools' && (app.data.toolById.get(app.route.tool) || app.data.tools[0])
    const extras = activeApi && app.model.related(activeApi.id, app.route.scope)
    const hasUses = extras?.inside?.length > 0
    return h(
      'header',
      { className: 'k-top bar' + (grid ? ' mapTop' : '') },
      !app.showNav &&
        !app.narrow &&
        h(
          Frag,
          null,
          ib('fold', '메뉴 펼치기', app.toggleNav),
          h(ScopeButton, { app, mini: true }),
          rule(),
        ),
      (app.depth > 0 || app.action) && ib('left', '이전 화면', app.back),
      h('h1', null, label),
      tabs,
      grow(),
      current === 'guide' &&
        !app.action &&
        app.data.managed_systems.length > 0 &&
        h(ExampleButton, { app }),
      current === 'records' &&
        !app.action &&
        app.route.scope.some((id) => id !== 'FDC') &&
        h(RunLink, { app }),
      hasUses &&
        action(
          'stack',
          span(
            'k-labelLong',
            '시스템별 사용처',
            extras.outside.length > 0 ? ' +' + extras.outside.length : '',
          ),
          () => app.panel('uses:' + activeApi.id),
          'btn k-source',
          {
            'aria-label': '시스템별 사용처' + (extras.outside.length ? ' +' + extras.outside.length : ''),
            title: '시스템별 사용처',
          },
        ),
      children,
      !app.action &&
        ib('fit', app.focus ? '집중 보기 종료' : '집중 보기', app.toggleFocus, {
          className: 'icon kicon k-focus',
          'aria-pressed': app.focus,
        }),
      !app.action &&
        !app.narrow &&
        ib('search', '선택한 시스템에서 검색', () => app.panel('finder'), {
          'aria-keyshortcuts': 'Control+k Meta+k',
        }),
    )
  }

  function LensGroup({ app, entry, other = false }) {
    const { id, count, uses } = entry
    return h(
      'section',
      { className: 'k-use-group' },
      div(
        'k-line',
        b(id),
        small(model.descriptions[id]),
        grow(),
        other
          ? action('plus', '추가', () => app.expand(uses[0].job.op.id, id), 'k-link', {
              'aria-label': id + ' 추가',
            })
          : small('절차 ' + count + '개'),
      ),
      !other &&
        uses.map(({ proc, job }) =>
          h(
            'button',
            {
              key: [proc.id, job.id].join('-'),
              type: 'button',
              className: 'k-use',
              onClick: () => app.guide(proc, job, false, true),
            },
            div('k-stack', b(proc.name), small(job.no, ' ', job.name)),
            grow(),
            icon('right', 15),
          ),
        ),
    )
  }
  function Lens({ app, id, dialog = false }) {
    const info = app.model.related(id, app.route.scope)
    if (!info.op) return null
    const { op, inside, outside, extend } = info
    const count = outside.reduce((a, g) => a + g.count, 0)
    return div(
      'k-lensInfo',
      div(
        'k-infoHead',
        span('k-tag', icon('tool', 14), 'API 사용처'),
        h('h2', null, op.name),
        div('k-url', b(op.method), h('code', null, op.path)),
        div('k-line', small('선택한 시스템 ', inside.length, '개 · 절차 ', info.count, '개')),
        dialog
          ? action('graph', '지도에서 보기', () => app.lens(id), 'btn k-block')
          : action('tool', '도구에서 보기', () => app.tools(op), 'btn k-block'),
      ),
      outside.length > 0 &&
        div(
          'k-more',
          heading('다른 시스템의 사용처', small('절차 ' + count + '개')),
          div(
            'k-moreRows',
            outside.map((g) =>
              h(
                'button',
                {
                  type: 'button',
                  key: g.id,
                  onClick: () => app.expand(id, g.id),
                  title: g.id + ' 추가',
                },
                b(g.id),
                grow(),
                small('절차 ' + g.count + '개'),
                span('k-assist', ' 추가'),
                icon('plus', 14),
              ),
            ),
          ),
          action('plus', '연결된 시스템 펼쳐보기', () => app.expand(id), 'btn primary k-block', {
            title: extend.join(' · ') + ' 보기',
          }),
        ),
      app.route.prior &&
        !model.same(app.route.prior, app.route.scope) &&
        action(
          'reset',
          countword(app.route.prior) + ' 범위로 복원',
          app.restore,
          'k-link k-block k-restore',
        ),
      div(
        'k-inUses',
        heading('선택한 시스템', small('작업 ' + inside.reduce((n, g) => n + g.uses.length, 0) + '개')),
        inside.map((g) => h(LensGroup, { key: g.id, app, entry: g })),
      ),
    )
  }
  function ToolList({ app, items }) {
    return div(
      'k-commonList',
      items.map((a) =>
        h(
          'button',
          { type: 'button', key: a.id, className: 'k-common', onClick: () => app.lens(a.id) },
          icon('tool', 16),
          div('k-stack', b(a.name), small(a.systems.join(' · '))),
          grow(),
          small('절차 ' + a.count + '개'),
          icon('right', 14),
        ),
      ),
    )
  }
  function Comparison({ app, items }) {
    const groups = model.bySystem(items),
      shared = model.common(items)
    return div(
      'k-compare',
      div(
        'k-compareHead',
        h('h2', null, groups.length + '개 시스템', span('k-sep', ' · '), '절차 ' + items.length + '개'),
        div(
          'k-tableHead',
          small('시스템'),
          ...Object.entries(model.kind).map(([key, name]) => span('k-cat k-' + key, span('k-pip'), name)),
        ),
        groups.map((group) => {
          const counts = Object.keys(model.kind).map(
            (c) => group.items.filter((p) => p.category === c).length,
          )
          return h(
            'button',
            {
              type: 'button',
              className: 'k-sysRow',
              key: group.id,
              title: group.id + '만 보기',
              onClick: () => app.apply([group.id]),
            },
            div('k-tableHead', b(group.id, icon('right', 14)), ...counts.map((n) => span('', n))),
            div(
              'k-ratio',
              ...counts.map(
                (n, i) =>
                  n > 0 && h('i', { className: 'k-' + Object.keys(model.kind)[i], style: { flex: n } }),
              ),
            ),
          )
        }),
      ),
      div(
        'k-pad',
        heading(h(Frag, null, '함께 쓰는 API ', span('k-counter', shared.length))),
        small('선택한 시스템 두 곳 이상에서 사용하는 API입니다.'),
        shared.length
          ? h(ToolList, { app, items: shared })
          : div('k-blank', '현재 조건에서 함께 쓰는 API가 없습니다.'),
      ),
    )
  }
  function Steps({ app, proc, job }) {
    const [opened, set] = state(() => new Set([job?.stageId || proc.stages[0]?.id]))
    const [filter, find] = state('')
    const anchor = ref(null)
    effect(() => {
      if (app.route.job && anchor.current)
        anchor.current.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
    }, [app.route.job])
    const stages = proc.stages.filter(
      (s) =>
        !filter ||
        [s.name, ...s.jobs.map((j) => j.name), String(s.number)].some((l) => l.includes(filter)),
    )
    return h(
      'section',
      { className: 'k-steps', ref: anchor },
      heading(
        '단계와 작업',
        action('flow', '업무 연결', () => app.map('connections', proc, job), 'k-link'),
      ),
      proc.stages.length > 9 && searchInput(filter, find, '단계 번호, 단계명, 작업명'),
      stages.map((s) => {
        const show = opened.has(s.id) || !!filter
        const active = job?.stageId === s.id
        return h(
          'div',
          { className: 'k-step' + (active ? ' k-current' : ''), key: s.id },
          h(
            'button',
            {
              type: 'button',
              'aria-expanded': show,
              onClick: () => {
                const a = new Set(opened)
                a.has(s.id) ? a.delete(s.id) : a.add(s.id)
                set(a)
                if (filter) find('')
              },
            },
            span('k-stageNo', String(s.number).padStart(2, '0')),
            span('ell', s.name),
            grow(),
            small(s.jobs.length),
            icon(show ? 'down' : 'right', 15),
          ),
          show &&
            div(
              'k-stepJobs',
              s.jobs.map((j) =>
                h(
                  'button',
                  {
                    key: j.id,
                    type: 'button',
                    'aria-current': j === job ? 'true' : undefined,
                    onClick: () => app.guide(proc, j, false, true),
                  },
                  small(j.no),
                  span('ell', j.name),
                  grow(),
                  icon(j.op ? 'tool' : 'work', 14),
                ),
              ),
            ),
        )
      }),
      stages.length === 0 && div('k-blank', '검색 결과가 없습니다.'),
    )
  }
  function Procedure({ app, proc, job }) {
    const run = app.data.runs.find((r) => r.workflow_id === proc.id && !r.closed_at)
    const uses = job?.op && app.model.related(job.op.id, app.route.scope)
    const mark = 'proc:' + proc.id,
      star = app.pins.includes(mark)
    return div(
      'k-info',
      div(
        'k-infoHead',
        div(
          'k-line',
          tag(proc),
          small(proc.system_id, proc.local ? ' · 내 등록 ' : ' · 게시 ', proc.version, '판'),
          grow(),
          h(
            'button',
            {
              type: 'button',
              className: 'icon k-star',
              title: star ? '즐겨찾기 해제' : '즐겨찾기',
              'aria-label': star ? '즐겨찾기 해제' : '즐겨찾기',
              'aria-pressed': star,
              onClick: () => app.togglePin(mark),
            },
            icon('star', 18, star),
          ),
        ),
        h('h2', null, proc.name),
        h('p', null, proc.description),
        div(
          'k-stats',
          b(proc.stages.length + '단계'),
          span('k-sep', '·'),
          '작업 ' + proc.jobs.length + '개',
          span('k-sep', '·'),
          'API ' + proc.count + '개',
        ),
        div(
          'k-actions',
          action('grid', '절차 열기', () => app.guide(proc, job), 'btn primary'),
          action('book', 'GSOP 읽기', () => app.guide(proc, job, true)),
        ),
        run &&
          btn(
            'k-running',
            () => app.record(run, job),
            icon('time', 15),
            '진행 중인 업무',
            grow(),
            b(run.completed + '/' + run.total),
            icon('right', 14),
          ),
      ),
      job?.op &&
        div(
          'k-apiStrip',
          btn(
            'k-apiLine',
            () => app.map('apis', proc, job),
            span('k-apiMark', icon('tool', 18)),
            div('k-stack', small(job.no + ' · API 관계'), b(job.op.name)),
            grow(),
            icon('right', 15),
          ),
          btn(
            'k-openUses',
            () => app.lens(job.op.id),
            icon('link', 15),
            uses.outside.length
              ? '다른 시스템 ' + uses.outside.length + '곳에서도 사용'
              : '사용처 · 절차 ' + uses.count + '개',
            grow(),
            span('', '보기'),
            icon('right', 14),
          ),
        ),
      h(Steps, { app, proc, job, key: proc.id }),
    )
  }
  function Right({ app, items, proc, job, api, close, wide }) {
    const title = api ? 'API로 연결된 업무' : proc ? proc.system_id + ' · 절차 상세' : '시스템 비교'
    return h(
      'aside',
      { className: 'k-detail', 'aria-label': title },
      wide &&
        div(
          'k-detailBar',
          api ? btn('k-text', app.clearLens, icon('left', 16), '지도 전체 보기') : b(title),
          grow(),
          proc &&
            app.data.systems.length > 1 &&
            !api &&
            btn('k-link', () => app.patch({ id: '', job: '', version: null }), '시스템 비교'),
          ib('close', '상세 닫기', close),
        ),
      h(
        'div',
        { className: 'k-detailBody', key: api?.id || proc?.id || 'compare' },
        api
          ? h(Lens, { app, id: api.id })
          : proc
            ? h(Procedure, { app, proc, job })
            : h(Comparison, { app, items }),
      ),
    )
  }
  function Directory({ app, items, pick, active, label = '절차 선택' }) {
    return div(
      'k-dir',
      model.bySystem(items).map((g) =>
        h(
          'section',
          { key: g.id },
          h(
            'h3',
            null,
            g.id,
            small('  ', model.descriptions[g.id]),
            grow(),
            small(g.items.length + '개'),
          ),
          g.items.map((p) =>
            h(
              'button',
              {
                key: p.id,
                type: 'button',
                'aria-pressed': active?.id === p.id,
                onClick: () => pick(p),
                title: label + ' · ' + p.name,
              },
              span('k-procIcon k-' + p.category, icon(jobGlyph[p.id], 17)),
              div(
                'k-stack',
                b(p.name),
                small(
                  model.kind[p.category] +
                    ' · ' +
                    p.stages.length +
                    '단계 · 작업 ' +
                    p.jobs.length +
                    '개',
                ),
              ),
              grow(),
              icon('right', 15),
            ),
          ),
        ),
      ),
      !items.length && div('k-blank', '조건에 맞는 절차가 없습니다.'),
    )
  }
  function PickMap({ app, view }) {
    const [val, set] = state('')
    const p = model.select(app.data.workflows, { q: val })
    return h(
      Modal,
      {
        title: (view === 'apis' ? 'API 관계' : '업무 연결') + ' · 절차 선택',
        close: () => app.panel(''),
        className: 'k-chooser',
      },
      searchInput(val, set, '절차, 작업, API 검색', { autoFocus: true }),
      h(Directory, { app, items: p, pick: (proc) => app.map(view, proc, model.jobOf(proc)) }),
    )
  }

  function collectPaths(scene, items, selected, shares, api, graph = model) {
    const lines = scene.edges.filter((e) => shares || e.type !== 'shared')
    if (selected && !scene.multi && shares && !api) {
      const ids = model.toolsOf([selected])
      for (const p of items) {
        if (p === selected) continue
        const same = model.toolsOf([p]).filter((id) => ids.includes(id))
        if (same.length)
          lines.push({
            a: selected.id,
            b: p.id,
            type: 'shared',
            pair: [selected.name, p.name],
            shared: same.map((id) => {
              const op = graph.catalog.toolById.get(id)
              return { ...op, count: 2, systems: [p.system_id] }
            }),
          })
      }
    }
    return lines
  }
  function pathShape(e, positions, scene, moved) {
    const a = positions.get(e.a),
      b = positions.get(e.b)
    if (!a || !b) return null
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dist = Math.max(Math.hypot(dx, dy), 1)
    let x = a.x + 0.5 * dx,
      y = a.y + 0.5 * dy
    if (e.type === 'shared' && !scene.multi) {
      const hub = positions.get(scene.hubs[0].id)
      const side = (x - hub.x) * -dy + (y - hub.y) * dx >= 0 ? 1 : -1
      const radius = side * Math.min(scene.flat || scene.narrow ? 43 : 84, 0.28 * dist)
      x -= (dy * radius) / dist
      y += (dx * radius) / dist
    }
    if (e.outer && scene.narrow && !scene.folded) x = -14
    if (e.type === 'uses' && scene.narrow && scene.multi && Math.abs(dy) > 170) x = 6
    let d = `M${a.x} ${a.y} Q${x} ${y} ${b.x} ${b.y}`
    if (e.branch && !moved[e.a] && !moved[e.b] && b.x - a.x > 55) {
      const u = a.x + 40,
        v = b.y - 29,
        z = Math.sign(v - a.y),
        r = Math.min(7, Math.abs(v - a.y) / 2)
      d = `M${a.x} ${a.y}H${u - r}Q${u} ${a.y} ${u} ${a.y + z * r}V${v - z * r}Q${u} ${v} ${u + r} ${v}H${b.x - 7}Q${b.x} ${v} ${b.x} ${b.y}`
    }
    return { ...e, d, x: (a.x + 2 * x + b.x) / 4, y: (a.y + 2 * y + b.y) / 4 }
  }
  function avoidText(el, k) {
    const plane = el?.querySelector('.k-plane')
    if (!plane || !k) return
    const origin = plane.getBoundingClientRect(),
      area = el.getBoundingClientRect()
    const obstacles = [...el.querySelectorAll('.k-ball,.k-titleNode,.k-key,.k-zoom')]
      .filter((x) => x.offsetWidth)
      .map((x) => x.getBoundingClientRect())
    for (const el of plane.querySelectorAll('.k-edge')) {
      const sx = +el.dataset.x,
        sy = +el.dataset.y
      const { width: w, height: h } = el.getBoundingClientRect()
      let best = Infinity,
        xx = sx,
        yy = sy,
        box
      for (let r = 0; r <= 146; r += 10) {
        const n = Math.max(1, Math.round(r / 3))
        for (let i = 0; i < n; i++) {
          const dx = r * Math.cos((i * 2 * Math.PI) / n),
            dy = r * Math.sin((i * 2 * Math.PI) / n)
          const x = sx + dx,
            y = sy + dy,
            left = origin.left + x * k - w / 2,
            top = origin.top + y * k - h / 2
          const right = left + w,
            bottom = top + h
          let cost = r
          if (
            left < area.left + 3 ||
            right > area.right - 3 ||
            top < area.top + 4 ||
            bottom > area.bottom - 4
          )
            cost += 5000
          for (const a of obstacles) {
            const cx = Math.min(right, a.right) - Math.max(left, a.left) + 5
            const cy = Math.min(bottom, a.bottom) - Math.max(top, a.top) + 5
            if (cx > 0 && cy > 0) cost += 190 + cx * cy
          }
          if (cost < best) {
            best = cost
            xx = x
            yy = y
            box = { left, right, top, bottom }
          }
        }
        if (best <= r) break
      }
      if (box) obstacles.push(box)
      el.style.left = xx + 'px'
      el.style.top = yy + 'px'
    }
  }
  const clamp = (n, a, b) => Math.min(Math.max(a, n), b)
  function Network({ app, items, selected, api, shares, pick, showExtra }) {
    const wrap = ref(null),
      [width, height] = useSize(wrap)
    const scene = memo(() => arrange(model, items, width, height, api), [items, width, height, api])
    const { W, H, flat, narrow, multi, small: tiny, folded } = scene
    const empty = { x: 0, y: 0, scale: 1 },
      [view, pan] = state(empty)
    const drag = ref(null),
      block = ref(0),
      [moving, moveState] = state(false),
      [hover, light] = state('')
    const ids = scene.points.map((n) => n.id).join('/')
    const [offsets, place] = state(() => app.moved.current)
    const scale = view.scale * scene.k
    const previous = ref(null),
      [tween, animate] = state(null)
    layout(() => {
      const last = previous.current
      previous.current = scene
      if (
        !last ||
        (last.multi === scene.multi && last.hubs.length === scene.hubs.length) ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        animate(null)
        return
      }
      const prior = new Map(last.points.map((n) => [n.id, n]))
      let frame,
        start = performance.now()
      const tick = (now) => {
        const progress = clamp((now - start) / 305, 0, 1)
        if (progress >= 1) {
          animate(null)
          return
        }
        const part = 1 - (1 - progress) ** 3,
          where = new Map()
        for (const n of scene.points) {
          const origin = prior.get(n.id)
          if (origin) {
            const x = (origin.x * W) / last.W,
              y = (origin.y * H) / last.H
            where.set(n.id, { x: x + (n.x - x) * part, y: y + (n.y - y) * part })
          }
        }
        animate(where)
        frame = requestAnimationFrame(tick)
      }
      tick(start)
      return () => cancelAnimationFrame(frame)
    }, [ids, W, H])
    const positions = new Map(
      scene.points.map((n) => {
        n = tween?.has(n.id) ? { ...n, ...tween.get(n.id) } : n
        const pos = offsets[n.id] || {}
        return [
          n.id,
          {
            ...n,
            x: clamp(n.x + (pos.dx || 0), n.shape === 'proc' ? 35 : 33, W - 35),
            y: clamp(n.y + (pos.dy || 0), 23, H - 38),
          },
        ]
      }),
    )
    const frame = { x: (width - W * scene.k) / 2 + view.x, y: (height - H * scene.k) / 2 + view.y }
    const lines = collectPaths(scene, items, selected, shares, api, app.model)
      .map((e) => pathShape(e, positions, scene, offsets))
      .filter(Boolean)
    const chain = new Set(lines.filter((e) => e.a === hover || e.b === hover).flatMap((e) => [e.a, e.b]))
    const signature = lines.map((e) => [e.a, e.b, e.shared?.length].join(',')).join(';')
    layout(() => {
      pan(empty)
      light('')
      drag.current = null
      moveState(false)
    }, [ids, width, height])
    layout(() => {
      const el = wrap.current
      if (!el || !width || !height || moving || tween) return
      let live = true
      const update = () => {
        if (live) avoidText(el, scale)
      }
      update()
      if (document.fonts?.status === 'loading') document.fonts.ready.then(update)
      const timer = setTimeout(update, 250)
      return () => {
        live = false
        clearTimeout(timer)
      }
    }, [ids, signature, view, width, height, moving, offsets, shares, !!tween])
    function zoom(to, x = width / 2, y = height / 2) {
      pan((s) => {
        const scale = clamp(to, 0.65, 2.75),
          f = scale / s.scale,
          cx = x - (width - W * scene.k) / 2,
          cy = y - (height - H * scene.k) / 2
        return { scale, x: cx + (s.x - cx) * f, y: cy + (s.y - cy) * f }
      })
    }
    const wheel = ref(null)
    wheel.current = (e) => {
      if (e.target.closest('.k-zoom') || !(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const r = wrap.current.getBoundingClientRect()
      zoom(view.scale * Math.exp(-e.deltaY * 0.002), e.clientX - r.left, e.clientY - r.top)
    }
    effect(() => {
      const el = wrap.current,
        listener = (e) => wheel.current(e)
      el.addEventListener('wheel', listener, { passive: false })
      return () => el.removeEventListener('wheel', listener)
    }, [])
    function shift(id, dx, dy) {
      place((previous) => {
        const o = previous[id] || {}
        const result = { ...previous, [id]: { dx: (o.dx || 0) + dx, dy: (o.dy || 0) + dy } }
        app.moved.current = result
        return result
      })
    }
    function down(e) {
      if (e.button !== 0 || e.isPrimary === false || e.target.closest('.k-zoom,.k-edge,.k-key,.k-folded'))
        return
      const dot = e.target.closest('[data-dot]')
      drag.current = {
        pid: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        id: dot?.dataset.dot,
        el: dot || e.currentTarget,
        start: false,
      }
    }
    function move(e) {
      const d = drag.current
      if (!d || d.pid !== e.pointerId) return
      const x = e.clientX - d.x,
        y = e.clientY - d.y
      if (!d.start && Math.hypot(x, y) < 5) return
      if (!d.start) {
        d.el.setPointerCapture?.(e.pointerId)
        d.start = true
        moveState(true)
      }
      d.x = e.clientX
      d.y = e.clientY
      if (d.id) shift(d.id, x / scale, y / scale)
      else pan((v) => ({ ...v, x: v.x + x, y: v.y + y }))
    }
    function up(e) {
      if (!drag.current || drag.current.pid !== e.pointerId) return
      if (drag.current.start) block.current = Date.now() + 210
      drag.current = null
      moveState(false)
    }
    function choose(n, e) {
      if (e.detail && Date.now() < block.current) return
      if (n.p) pick(n.p)
      else if (n.api) showExtra()
      else if (multi) app.apply([n.system])
      else app.panel('scope')
    }
    function dot(n) {
      const { p, system: s, api: op, shape } = n,
        active = p && selected?.id === n.id
      const title = p?.name || op?.name || s
      const label = p
        ? `${p.stages.length}단계 · 작업 ${p.jobs.length}개`
        : op
          ? '호출 작업 보기'
          : `${n.items.length}개 절차`
      return h(
        'button',
        {
          type: 'button',
          className:
            'k-node k-node-' +
            shape +
            ' k-' +
            (p?.category || 'base') +
            (active ? ' now' : '') +
            (chain.has(n.id) ? ' lit' : ''),
          key: n.id,
          'data-dot': n.id,
          'aria-pressed': p ? !!active : undefined,
          title: title + ' · ' + label,
          'aria-label': op && (flat || (narrow && multi)) ? title + ' ' + label : undefined,
          style: { left: n.x, top: n.y },
          onKeyDown: (e) => {
            const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[
              e.key
            ]
            if (dir) {
              e.preventDefault()
              const step = e.shiftKey ? 28 : 8
              shift(n.id, dir[0] * step, dir[1] * step)
            }
          },
          onMouseEnter: () => light(n.id),
          onMouseLeave: () => light(''),
          onFocus: () => light(n.id),
          onBlur: () => light(''),
          onClick: (e) => choose(n, e),
        },
        span(
          'k-ball',
          p
            ? icon(jobGlyph[p.id], tiny ? 18 : 24)
            : op
              ? icon('tool', tiny ? 22 : 26)
              : h(Frag, null, b(s), small(label)),
        ),
        (p || (op && !(flat || (narrow && multi)))) &&
          span('k-titleNode', b(title), !tiny && small(label)),
      )
    }
    const reset = () => {
      app.moved.current = {}
      place({})
      pan(empty)
    }
    const edgeButtons = lines
      .filter((e) => e.shared)
      .map((e) =>
        h(
          'button',
          {
            type: 'button',
            key: e.a + e.b,
            className: 'k-edge',
            style: { left: e.x, top: e.y },
            'data-x': e.x,
            'data-y': e.y,
            title: e.pair.join(' · ') + ' 공통 API',
            'aria-label': e.pair.join(' · ') + ' 공통 API ' + e.shared.length + '개',
            onClick: () => app.panel({ pair: e.pair, items: e.shared }),
          },
          icon('tool', 13),
          !narrow && multi && '공통 API ',
          e.shared.length + '개',
        ),
      )
    return h(
      'section',
      {
        ref: wrap,
        className: 'k-network',
        'aria-label': '시스템과 절차의 관계',
        'data-small': tiny,
        'data-flat': flat,
        'data-moving': moving,
        'data-narrow': narrow,
        'data-combo': multi,
        'data-lens': !!api,
        'data-fold': folded,
        onPointerDown: down,
        onPointerMove: move,
        onPointerUp: up,
        onPointerCancel: up,
        onLostPointerCapture: up,
        onPointerLeave: (e) => {
          if (!drag.current?.start) up(e)
        },
      },
      h(
        'div',
        {
          className: 'k-plane',
          style: {
            width: W,
            height: H,
            transform: `translate(${frame.x}px,${frame.y}px) scale(${scale})`,
          },
        },
        h(
          'svg',
          { width: W, height: H, className: 'k-wires', 'aria-hidden': true },
          lines.map((e) =>
            h('path', {
              key: e.a + '-' + e.b,
              d: e.d,
              className:
                e.type +
                (selected?.id === e.b && e.type === 'member' ? ' on' : '') +
                (e.a === hover || e.b === hover ? ' glow' : ''),
            }),
          ),
        ),
        !tween && edgeButtons,
        [...positions.values()].map(dot),
      ),
      folded &&
        btn(
          'k-folded',
          () => app.patch({ list: true }),
          icon('list', 14),
          '절차 ' + items.length + '개 목록',
        ),
      div(
        'k-key',
        (!api || multi) && span('', h('i'), '시스템 소속'),
        api
          ? span('', h('i', { className: 'dashed' }), 'API 사용')
          : shares && span('', h('i', { className: 'dashed' }), '공통 API'),
      ),
      div(
        'k-zoom',
        ib('minus', '축소', () => zoom(view.scale - 0.2), { disabled: view.scale <= 0.65 }),
        h(
          'button',
          {
            type: 'button',
            onClick: () => pan(empty),
            title: '화면에 맞추기',
            'aria-label': Math.round(100 * view.scale) + '% 화면에 맞추기',
          },
          Math.round(100 * view.scale) + '%',
        ),
        ib('plus', '확대', () => zoom(view.scale + 0.2), { disabled: view.scale >= 2.75 }),
        rule(),
        ib('reset', '배치 초기화', reset),
      ),
    )
  }

  function MapHome({ app }) {
    const { route, data } = app
    const [shown, toggle] = state(true),
      [draw, show] = state(false),
      [shares, setShares] = state(true),
      [openSearch, search] = state(false)
    const bound = ref(null),
      [w, ht] = useSize(bound)
    const wide = w >= 931 && ht > 388
    const phone = w > 0 && w < 668
    const items = memo(
      () => model.select(data.workflows, route),
      [data, route.q, route.category, route.api],
    )
    const api = route.api && data.toolById.get(route.api)
    const multi = model.bySystem(items).length > 1
    const selected = !api && (items.find((p) => p.id === route.id) || (!multi && items[0]))
    const job = selected && model.jobOf(selected, route.job)
    const setDetails = () => {
      if (wide) toggle(true)
      else show(true)
    }
    effect(() => {
      if (api) show(false)
    }, [route.api, route.scope.join(',')])
    const pick = (p) => {
      if (api) {
        const use = p.calls.find((j) => j.op.id === api.id)
        if (use) app.guide(p, use, false, true)
        return
      }
      app.patch({ id: p.id, version: p.version, job: '', stage: '' })
      setDetails()
    }
    function selectMode(view) {
      if (view === 'all') {
        app.clearLens()
        return
      }
      if (selected) app.map(view, selected, view === 'apis' && !job?.op ? selected.calls[0] : job)
      else app.panel('pick:' + view)
    }
    const names = [
      ['all', '전체 업무', 'graph'],
      ['connections', '업무 연결', 'flow'],
      ['apis', 'API 관계', 'tool'],
    ]
    const tabs = h(
      'div',
      { className: 'tabs k-mapTabs', 'aria-label': '업무 지도 보기' },
      names.map(([key, title, svg]) =>
        h(
          'button',
          {
            key,
            type: 'button',
            'aria-pressed': key === 'all',
            className: key === 'all' ? 'active' : '',
            onClick: () => selectMode(key),
          },
          icon(svg, 15),
          title,
        ),
      ),
    )
    const count = (cat) => data.workflows.filter((p) => !cat || p.category === cat).length
    const bar = h(
      Header,
      { tabs },
      action(
        route.list ? 'graph' : 'list',
        span('k-labelLong', route.list ? '지도 보기' : '목록 보기'),
        () => app.patch({ list: !route.list }),
        'btn k-swap',
        {
          'aria-label': route.list ? '지도 보기' : '목록 보기',
          title: route.list ? '지도 보기' : '목록 보기',
        },
      ),
    )
    const filters = api
      ? div(
          'k-line k-lensBar',
          ib('left', '공통 API 보기 닫기', app.clearLens),
          rule(),
          icon('tool', 17),
          b(api.name),
          small('절차 ' + items.length + '개'),
          grow(),
          route.prior && btn('k-link k-restoreSmall', app.restore, icon('reset', 15), '범위 복원'),
        )
      : div(
          'k-line k-filters',
          (!phone || !openSearch) &&
            div(
              'k-filtersList',
              [['', '전체'], ...Object.entries(model.kind)].map(([key, name]) =>
                h(
                  'button',
                  {
                    type: 'button',
                    key: key || 'all',
                    className: 'k-' + (key || 'base'),
                    'aria-pressed': (route.category || '') === key,
                    onClick: () => app.patch({ category: key, list: !!route.list }),
                  },
                  key && span('k-pip'),
                  name,
                  span('k-fCount', count(key)),
                ),
              ),
            ),
          grow(),
          (!phone || openSearch) &&
            searchInput(route.q || '', (q) => app.patch({ q }), '절차, 작업, API 검색', {
              'data-search': 'primary',
              autoFocus: phone && openSearch,
            }),
          phone &&
            ib(
              openSearch ? 'close' : 'search',
              openSearch ? '검색 닫기' : '절차 검색',
              () => {
                if (openSearch) app.patch({ q: '' })
                search(!openSearch)
              },
              { 'data-open-search': '1' },
            ),
          !route.list &&
            ib('link', shares ? '공통 API 숨기기' : '공통 API 보기', () => setShares(!shares), {
              'aria-pressed': shares,
              className: 'icon kicon k-showEdges',
            }),
        )
    const details = items.length > 0
    const content = h(Right, {
      app,
      items,
      proc: selected,
      job,
      api,
      wide,
      close: () => {
        show(false)
        toggle(false)
      },
    })
    return h(
      Frag,
      null,
      bar,
      h(
        'div',
        { className: 'k-map', ref: bound, 'data-detail': wide && shown && details },
        div(
          'k-board',
          div(
            'k-line k-tray',
            filters,
            wide &&
              details &&
              ib('fold', shown ? '상세 접기' : '상세 열기', () => toggle(!shown), {
                'aria-pressed': shown,
              }),
          ),
          !details
            ? div(
                'k-empty',
                icon('search', 25),
                b('조건에 맞는 업무 절차가 없습니다.'),
                action(
                  'reset',
                  '검색과 목적 초기화',
                  () => app.patch({ q: '', category: '', api: '' }),
                  'btn',
                ),
              )
            : route.list
              ? h(Directory, { app, items, pick, active: selected })
              : h(Network, { app, items, selected, api, shares, pick, showExtra: setDetails }),
          !wide &&
            details &&
            btn(
              'k-summary',
              setDetails,
              icon(api ? 'tool' : selected ? 'work' : 'stack', 17),
              b(api ? api.name : selected ? selected.name : '시스템 비교'),
              small(
                api
                  ? '사용처 ' + items.length + '개'
                  : selected
                    ? selected.stages.length + '단계 · 작업 ' + selected.jobs.length + '개'
                    : '공통 API ' + model.common(items).length + '개',
              ),
              grow(),
              icon('up', 15),
            ),
        ),
        wide && shown && details && content,
        !wide &&
          draw &&
          details &&
          h(
            Modal,
            {
              title: api ? 'API 사용처' : selected ? '절차 상세' : '시스템 비교',
              close: () => show(false),
              className: 'k-phoneDetail',
            },
            content,
          ),
      ),
    )
  }
  function GuideHelp({ close }) {
    return h(
      Modal,
      { title: '71번 통합 시안', close, className: 'k-help' },
      h('h3', null, '절차 등록에서 시험해 보세요.'),
      h(
        'p',
        null,
        '절차 이름을 적고 평소 하던 일을 한 줄에 하나씩 적으세요. 작업을 선택해 API 연결을 눌러 예상 결과를 확인한 뒤 적용하세요. 판단이 필요한 작업은 직접 수행으로 두면 시험 실행에서 확인할 수 있습니다.',
      ),
      h('h3', null, '한 번 선택하면 모든 메뉴에 적용됩니다.'),
      h(
        'p',
        null,
        '왼쪽 위에서 시스템을 하나 이상 선택하세요. 이 시안에서는 EMS와 APC 예시를 편집할 수 있습니다. FDC는 조회만 가능합니다.',
      ),
      h(
        'p',
        null,
        '기본으로 사용할 시스템은 선택 창에서 지정할 수 있습니다. 저장을 지원하지 않는 환경에서는 현재 화면을 열어 둔 동안 유지됩니다.',
      ),
      h('h3', null, '업무 지도에서 읽는 세 가지 관계'),
      h(
        'p',
        null,
        '실선은 절차가 속한 시스템, 점선은 같은 API를 쓰는 관계입니다. 실제 값이 전달되는 방향은 작업 상세의 입력과 후속 작업에서 확인하세요.',
      ),
      h(
        'p',
        null,
        '노드와 빈 공간을 끌어 배치를 바꾸고, 커서가 놓인 노드는 방향키로 이동할 수 있습니다.',
      ),
      div(
        'k-shortcuts',
        ...[
          'Ctrl K · 선택한 시스템에서 검색',
          '/ · 현재 목록에서 검색',
          'F · 집중 보기',
          'Esc · 닫기',
        ].map((v) => div('', v)),
      ),
      small(
        '합성 데이터입니다. 등록한 업무 기능, 예시 API, 초안과 기본 시스템은 이 브라우저에만 저장됩니다. 모의 실행 기록은 탭을 닫거나 새로 고치면 사라집니다.',
      ),
    )
  }

  function initialPage(defaultScope) {
    let r = { space: 'map', scope: defaultScope }
    try {
      const loc = window.location
      const params = new URLSearchParams(
        loc.hash.startsWith('#/') ? loc.hash.split('?')[1] || '' : loc.search,
      )
      if (params.has('scope')) r.scope = model.canonical(params.get('scope'))
      if (params.has('api')) r.api = params.get('api')
      if (/\/all(\.html)?\/?$/.test(loc.pathname)) r.scope = model.visible
      if (/\/alarm-map(\.html)?\/?$/.test(loc.pathname)) {
        r.api = 'alarm'
        if (!params.has('scope')) {
          r.prior = r.scope
          r.scope = model.related('alarm', r.scope).extend
        }
      }
    } catch {}
    if (entry() !== 'map') {
      r.space = ['api', 'register', 'functions'].includes(entry()) ? 'tools' : 'guide'
      r.hub = r.space === 'tools'
      const id = entry() === 'lot' ? 'APC' : 'EMS'
      if (!r.scope.includes(id) || entry() === 'lot') r.scope = [id]
    }
    return model.normalize(r)
  }
  function Work() {
    const gs = useGsop()
    const model = memo(() => makeModel(gs.registry, gs.catalog), [gs.registry, gs.catalog])
    const [defaultScope, saveDefault] = state(preference),
      [route, setRoute] = state(() => initialPage(defaultScope))
    const [action, setAction] = state(() =>
        !['map', 'api', 'register', 'functions', 'guide'].includes(entry())
          ? { kind: 'gsop', systemId: gs.doc.system }
          : null,
      ),
      [overlay, display] = state(''),
      [toast, notify] = state('')
    const [collapsed, fold] = state(false),
      [drawer, showDrawer] = state(false),
      [depth, depthSet] = state(0)
    const [pins, savePins] = state(['proc:shift', 'proc:work005', 'api:alarm']),
      [recent, visit] = state(['regular', 'incident'])
    const stack = ref([]),
      moved = ref({}),
      locks = ref({ dirty: false, pending: false }),
      serial = ref(0)
    const ask = useAsk(),
      narrow = useMedia('(max-width: 1040px)'),
      compact = useMedia('(max-width: 1210px)')
    const scope = route.scope,
      scopeKey = scope.join(',')
    const data = memo(() => {
      const view = model.projection(scope, route.run)
      for (const p of view.workflows)
        if (p.local) p.trials = gs.runs.filter((r) => r.doc.id === p.localDocId).length
      return view
    }, [scopeKey, route.run, model, gs.runs])
    const access = memo(() => model.chosen(data), [data])
    const focus = !!route.focus && !action
    const showNav = !narrow && !focus && !collapsed && !compact
    const side = showNav || drawer,
      displayData = action?.kind === 'api' || action?.kind === 'register'
    const now =
      route.space === 'guide'
        ? data.byId.get(route.id) || data.workflows[0]
        : route.space === 'records'
          ? data.record
          : null
    const currentOp = route.space === 'tools' ? data.toolById.get(route.tool) || data.tools[0] : null
    const opEditable =
      !currentOp || currentOp.uses.some((u) => data.managed_systems.includes(u.proc.system_id))
    const readOnly = now
      ? !data.managed_systems.includes(now.system_id)
      : !data.managed_systems.length || !opEditable
    const currentKey = action
      ? ['work', 'trial', 'record'].includes(action.kind)
        ? 'records'
        : displayData
          ? 'tools'
          : 'guide'
      : route.space
    const active = menus.find((r) => r[0] === currentKey) || menus[0]
    const toggleNav = () => {
      if (narrow || compact || focus) showDrawer(!drawer)
      else fold(!collapsed)
    }
    const close = () => {
      showDrawer(false)
      display('')
      notify('')
    }
    const panel = (which) => {
      if (!locks.current.pending) {
        showDrawer(false)
        display(which)
      }
    }
    const guard = async (fn) => {
      if (locks.current.pending) return
      if (
        locks.current.dirty &&
        !(await ask(
          '작성 화면에서 나갈까요?',
          '현재 열어 둔 시안의 입력이 사라집니다.',
          '입력 버리고 이동',
          true,
        ))
      )
        return
      if (locks.current.pending) return
      locks.current.dirty = false
      fn()
    }
    function navigate(next, reset = false, save = true) {
      const result = model.normalize({ scope, ...next })
      if (reset) stack.current = []
      else if (save) stack.current.push(route)
      depthSet(stack.current.length)
      close()
      setAction(null)
      setRoute(result)
    }
    const go = (next, reset = false) => guard(() => navigate(next, reset))
    function patch(fields) {
      setRoute((old) => model.normalize({ ...old, ...fields }))
    }
    function back() {
      guard(() => {
        close()
        if (action) {
          setAction(null)
          return
        }
        if (stack.current.length) {
          setRoute(stack.current.pop())
          depthSet(stack.current.length)
        } else navigate({ space: 'map' }, true)
      })
    }
    const home = (space) =>
      go({ space, hub: space === 'tools', view: space === 'map' ? 'all' : undefined }, true)
    function openEditor(systemId) {
      close()
      const selected = scope.includes(systemId) ? scope : [systemId]
      if (!scope.includes(systemId)) notify(systemId + ' 시스템으로 전환했습니다.')
      setRoute(model.normalize({ space: 'guide', scope: selected }))
      setAction({ kind: 'gsop', systemId })
      stack.current = []
      depthSet(0)
    }
    const guide = (proc, job, reader = false, center = false) =>
      go({
        space: 'guide',
        id: proc.id,
        version: proc.version,
        job: job?.id,
        reader,
        focus: center && !narrow,
      })
    const tools = (op, job, proc) =>
      go({ space: 'tools', tool: op.id, job: job?.id, id: proc?.id, version: proc?.version })
    const map = (view, proc, job) =>
      go({
        space: 'map',
        view,
        id: proc?.id,
        version: proc?.version,
        job: job?.id,
        detail: !!job && !narrow,
      })
    const records = (proc, job) =>
      proc?.local
        ? gs.show('runs', { docId: proc.localDocId })
        : go({ space: 'records', id: proc?.id, version: proc?.version, job: job?.id })
    const record = (run, job, attempt) =>
      go({ space: 'records', run: run.id, job: job?.id, attempt: attempt?.id })
    const togglePin = (id) => savePins((a) => (a.includes(id) ? a.filter((n) => n !== id) : [id, ...a]))
    const launch = (next) => {
      if (['register', 'api'].includes(next.kind) && data.managed_systems.length) {
        gs.setToolTab('api')
        gs.selectApi('new')
        home('tools')
        return
      }
      if (next.kind === 'drafts' && data.managed_systems.length) return gs.show('library')
      if (locks.current.pending) return
      const local = gs.registry.find(
        (r) => r.id === next.workflowId && data.managed_systems.includes(r.doc.system),
      )
      if (local && ['edit', 'work', 'trial'].includes(next.kind)) {
        gs.restore(app, local.doc, next.kind !== 'edit')
        return
      }
      if (next.runId || ['trial', 'test', 'record'].includes(next.kind))
        return notify('기존 기록은 조회 전용입니다. 절차 등록에서 시험 실행을 이용하세요.')
      if (
        next.systemId
          ? !data.managed_systems.includes(next.systemId)
          : !data.managed_systems.length || (next.apiId && !opEditable)
      )
        return notify(
          '현재 범위에서는 조회만 가능합니다. EMS나 APC를 선택하면 등록과 수행 준비를 볼 수 있습니다.',
        )
      guard(() => {
        close()
        setAction({ ...next, key: ++serial.current })
      })
    }
    const register = () => {
      const id = scope.includes(gs.doc.system) ? gs.doc.system : data.managed_systems[0]
      if (!id) return
      if (route.space === 'guide' && gs.currentEdition) {
        gs.load(app, null, 'blank', id)
        return
      }
      gs.selectSystem(id)
      openEditor(id)
    }
    function apply(list, preserve = false) {
      if (!model.norm(list).length) return
      if (model.same(scope, model.canonical(list))) {
        close()
        if (preserve) {
          saveDefault(scope)
          const saved = remember(scope)
          notify(
            saved ? '기본 시스템 설정을 저장했습니다.' : '이 화면을 사용하는 동안 기본값을 유지합니다.',
          )
        }
        return
      }
      guard(() => {
        const scope = model.canonical(list)
        const next = model.changeScope(route, scope)
        if (model.same(scope, route.scope)) close()
        else {
          stack.current = stack.current.map((p) => model.changeScope(p, scope))
          navigate(next, false, false)
          if (action?.kind === 'gsop' && scope.some((x) => x !== 'FDC')) {
            const id = scope.includes(gs.doc.system) ? gs.doc.system : scope.find((k) => k !== 'FDC')
            gs.selectSystem(id)
            setAction({ ...action, systemId: id })
          }
        }
        if (preserve) {
          saveDefault(scope)
          const saved = remember(scope)
          notify(
            saved
              ? '기본 시스템 설정을 저장했습니다.'
              : '현재 화면에서 기본값을 변경했습니다. 이 환경에서는 다시 열면 초기화될 수 있습니다.',
          )
        }
      })
    }
    function lens(api) {
      const here = model.related(api, scope)
      if (!here.op) return
      const use = here.inside.flatMap((g) => g.uses).find((u) => u.proc.id === route.id)
      go({ space: 'map', view: 'all', api, id: use?.proc.id, job: use?.job.id })
    }
    const expand = (id, sys) => go(model.expand(route, id, sys))
    const restore = () => {
      if (route.prior) apply(route.prior)
    }
    function clearLens() {
      if (!route.api) {
        patch({ category: '', q: '', view: 'all' })
        return
      }
      while (stack.current.at(-1)?.api) stack.current.pop()
      const last = stack.current.at(-1)
      if (last?.space === 'map' && last.view === 'all') {
        stack.current.pop()
        navigate(model.same(last.scope, scope) ? last : model.changeScope(last, scope), false, false)
      } else navigate({ space: 'map', scope, id: route.id, job: route.job }, false, false)
    }
    const toggleFocus = () => {
      showDrawer(false)
      patch({ focus: !focus })
    }
    const app = {
      model,
      locks: locks.current,
      openEditor,
      gs,
      notify,
      data: opEditable ? data : { ...data, is_admin: false },
      initial: access.initial,
      route,
      action,
      depth,
      active,
      focus,
      showNav,
      narrow,
      drawer,
      overlay,
      readOnly,
      defaultScope,
      moved,
      pins,
      recent,
      go,
      home,
      back,
      patch,
      guide,
      map,
      tools,
      records,
      record,
      launch,
      register,
      apply,
      panel,
      expand,
      lens,
      restore,
      clearLens,
      toggleFocus,
      toggleNav,
      togglePin,
      Header,
      user: { name: identity.name, id: 'demo' },
      loading: false,
      refresh: () => {},
      setDrawer: showDrawer,
      setCompact: fold,
    }
    const editor = {
      bridge: access,
      locks: locks.current,
      action,
      back,
      replaceAction: (next) => {
        locks.current.dirty = false
        setAction({ ...next, key: ++serial.current })
      },
      finish: (next, msg) => {
        locks.current.dirty = false
        setAction(null)
        if (next) navigate(next)
        if (msg) notify(msg)
      },
      key: action?.key,
    }
    effect(() => {
      showDrawer(false)
    }, [narrow, compact])
    effect(() => {
      if (!toast) return
      const timer = setTimeout(() => notify(''), 4200)
      return () => clearTimeout(timer)
    }, [toast])
    effect(() => {
      if (route.space === 'guide' && now?.id)
        visit((history) => [now.id, ...history.filter((id) => id !== now.id)].slice(0, 5))
    }, [route.space, now?.id])
    effect(() => {
      function keys(e) {
        if (e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]')) return
        const key = e.key.toLowerCase()
        if (key === 'escape' && drawer) {
          showDrawer(false)
          return
        }
        if (action?.kind === 'gsop') return
        if (key === 'escape' && action) {
          back()
          return
        }
        if (action) return
        if ((e.ctrlKey || e.metaKey) && key === 'k') {
          e.preventDefault()
          panel('finder')
          return
        }
        if (
          e.ctrlKey ||
          e.altKey ||
          e.metaKey ||
          e.target.closest('input,textarea,select,[contenteditable]')
        )
          return
        if (key === 'escape' && focus) toggleFocus()
        else if (key === 'escape' && route.api) clearLens()
        if (key === 'f') {
          e.preventDefault()
          toggleFocus()
        }
        if (key === '?') panel('help')
        if (key === '/') {
          e.preventDefault()
          const target = [...document.querySelectorAll('[data-search="primary"]')].find(
            (el) => el.offsetWidth > 0,
          )
          if (target) target.focus()
          else {
            const open = document.querySelector('[data-open-search]')
            if (open) open.click()
            else panel('finder')
          }
        }
      }
      document.addEventListener('keydown', keys)
      return () => document.removeEventListener('keydown', keys)
    })
    const showPage =
      route.space === 'tools' && route.hub && data.managed_systems.length
        ? h(ToolHub, { app, ScopeButton })
        : route.space === 'map' && route.view === 'all'
          ? h(MapHome, { app })
          : h(pages[route.space], { key: scopeKey + route.space })
    function dialog() {
      if (!overlay) return null
      const dismiss = () => display('')
      if (typeof overlay === 'object')
        return h(
          Modal,
          { title: '공통 API ' + overlay.items.length + '개', close: dismiss, className: 'k-popup' },
          h('p', null, overlay.pair.join(' · ')),
          h(ToolList, { app, items: overlay.items }),
        )
      if (overlay === 'finder') return h(Finder, { close: dismiss })
      if (overlay === 'scope') return h(Picker, { app })
      if (overlay === 'help') return h(GuideHelp, { close: dismiss })
      if (overlay.startsWith('pick:')) return h(PickMap, { app, view: overlay.slice(5) })
      if (overlay.startsWith('uses:'))
        return h(
          Modal,
          { title: '시스템별 사용처', close: dismiss, className: 'k-usageModal' },
          h(Lens, { app, id: overlay.slice(5), dialog: true }),
        )
      return null
    }
    return h(
      Workspace.Provider,
      { value: app },
      h(
        'div',
        {
          className: 'app k-root',
          'data-space': route.space,
          'data-readonly': readOnly,
          'data-rail': showNav,
          'data-narrow': narrow,
          'data-focus': focus,
        },
        drawer &&
          h('button', {
            type: 'button',
            'aria-label': '메뉴 바깥 닫기',
            className: 'k-shade',
            onClick: () => showDrawer(false),
          }),
        side && h(Sidebar, { app }),
        h(
          'main',
          { inert: drawer || undefined },
          narrow &&
            div(
              'k-mobile',
              ib('menu', '메뉴 펼치기', toggleNav),
              h(ScopeButton, { app, mini: true }),
              grow(),
              action?.kind === 'gsop' &&
                btn(
                  'g-quiet g-note68',
                  () => panel('help'),
                  '71번 시안 · 사내 저장·실행 안 됨',
                  icon('help', 15),
                ),
              !action && ib('search', '선택한 시스템에서 검색', () => panel('finder')),
              !action && ib('help', '시안 안내', () => panel('help')),
            ),
          action?.kind === 'gsop'
            ? h(Editor, { app, ScopeButton })
            : action && !displayData
              ? h(['work', 'record', 'trial'].includes(action.kind) ? Perform : Studio, editor)
              : showPage,
          displayData && h(ToolForm, editor),
          !showNav && action?.kind !== 'gsop' && div('k-footnote', '71번 시안 · 사내 저장·실행 안 됨'),
          toast &&
            h(
              'div',
              { role: 'status', className: 'k-toast' },
              toast,
              ib('close', '안내 닫기', () => notify('')),
            ),
        ),
        dialog(),
        h(Dialogs, { app }),
      ),
    )
  }
  class Boundary extends React.Component {
    constructor(props) {
      super(props)
      this.state = { issue: false }
    }
    static getDerivedStateFromError() {
      return { issue: true }
    }
    render() {
      return this.state.issue
        ? div(
            'k-empty',
            b('화면을 다시 열어 주세요.'),
            btn('btn', () => this.setState({ issue: false }), '지도로 돌아가기'),
          )
        : this.props.children
    }
  }
  return {
    Work,
    Header,
    MapHome,
    Directory,
    Picker,
    Sidebar,
    Network,
    Procedure,
    Comparison,
    Steps,
    Right,
    ScopeButton,
    Lens,
    ToolList,
    PickMap,
    collectPaths,
    pathShape,
    initialPage,
    Boundary,
  }
}
