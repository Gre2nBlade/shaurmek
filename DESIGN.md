---
version: alpha
name: "Shaurmek"
description: "Дизайн-система веб-приложения «Шаурмек» – учёт остатков, сроков годности по ФЕФО, стоп-лист и горячие предложения."
colors:
  primary: "#2B1F1B"
  background-canvas: "#FAF5EA"
  surface-card: "#FFFDF7"
  surface-muted: "#F3ECE0"
  foreground-primary: "#2D2620"
  foreground-secondary: "#5E554B"
  foreground-muted: "#8C8274"
  border-subtle: "#E7DFCF"
  border-strong: "#D2C7B2"
  border-divider: "#C4B8A0"
  border-header: "#D2C7B3"
  brand-amber: "#FFA81F"
  brand-tomato: "#F0432A"
  brand-herb: "#22A45D"
  brand-plum: "#7B2D8E"
  brand-ink: "#2B1F1B"
  status-fresh: "#1B7A43"
  status-fresh-bg: "#E8F4E9"
  status-expiring: "#A85B06"
  status-expiring-bg: "#FDF2DA"
  status-critical: "#C53022"
  status-critical-bg: "#FCE9E4"
  status-expired: "#6E675E"
  status-expired-bg: "#EFEBE1"
typography:
  sans:
    fontFamily: "Google Sans"
  mono:
    fontFamily: "JetBrains Mono"
  display:
    fontFamily: "Google Sans"
    fontSize: "28px"
    lineHeight: "34px"
    fontWeight: 600
    letterSpacing: "-0.02em"
  heading-lg:
    fontFamily: "Google Sans"
    fontSize: "22px"
    lineHeight: "28px"
    fontWeight: 600
    letterSpacing: "-0.015em"
  heading-md:
    fontFamily: "Google Sans"
    fontSize: "18px"
    lineHeight: "24px"
    fontWeight: 600
  heading-sm:
    fontFamily: "Google Sans"
    fontSize: "15px"
    lineHeight: "20px"
    fontWeight: 600
  body:
    fontFamily: "Google Sans"
    fontSize: "14px"
    lineHeight: "20px"
    fontWeight: 400
  body-sm:
    fontFamily: "Google Sans"
    fontSize: "13px"
    lineHeight: "18px"
    fontWeight: 400
  caption:
    fontFamily: "Google Sans"
    fontSize: "12px"
    lineHeight: "16px"
    fontWeight: 500
    letterSpacing: "0.01em"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
  xxxl: "48px"
rounded:
  sm: "6px"
  md: "10px"
  lg: "12px"
  xl: "16px"
  xxl: "24px"
  full: "9999px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface-card}"
    typography: "{typography.heading-sm}"
    rounded: "{rounded.lg}"
    height: "40px"
    padding: "0 16px"
  button-secondary:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.foreground-primary}"
    typography: "{typography.heading-sm}"
    rounded: "{rounded.lg}"
    height: "40px"
    padding: "0 14px"
  card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.foreground-primary}"
    rounded: "{rounded.xl}"
    padding: "16px"
  input:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.foreground-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 12px"
---

# Дизайн-система

## Обзор
Дизайн-система **«Шаурмек»** – операционного веб-приложения для контроля складских остатков шаурменной, сроков годности партий по принципу ФЕФО (*First Expired, First Out*), автоматического стоп-листа и рекомендаций приоритетных продаж («Горячих предложений»). Спокойная тёпло-кремовая светлая рабочая область сочетается с контрастной цветовой индикацией статусов на базе фирменной палитры (`logo/*.svg`). Полные десктопные и мобильные макеты ведутся в [макетах Figma](https://www.figma.com/design/Pt0keQz7qcOpRdqQMOBgt7/%D0%A8%D0%B0%D1%83%D1%80%D0%BC%D0%B5%D0%BA?node-id=0-1&t=H7nVz0sxUJawJW3c-1).

## Цвета
- **Нейтральный фон и карточки**: используйте `background-canvas` как основной фон приложения и `surface-card` с рамкой `border-subtle` для рабочих панелей, таблиц и карточек блюд. Токен `surface-muted` применяется для шапок таблиц, сгруппированных панелей фильтров и неактивных состояний.
- **Фирменные акценты**: `brand-ink` закреплён за основными кнопками действий и логотипом; `brand-amber`, `brand-tomato`, `brand-herb` и `brand-plum` взяты из спиральной эмблемы «Шаурмек» и выделяют важные статусы, графики и индикаторы «Горячих предложений».
- **Семантика склада и сроков годности**: на всех экранах строго сочетайте текстовый токен и соответствующий фоновый оттенок:
  - `Свежее`: `status-fresh` на `status-fresh-bg`
  - `Истекает скоро`: `status-expiring` на `status-expiring-bg`
  - `Критично`/`Стоп-лист`: `status-critical` на `status-critical-bg`
  - `Просрочено`/`Израсходовано`: `status-expired` на `status-expired-bg`

## Темы

### 1. Чистая светлая тема (тёплая палитра)
Тёплые светлые поверхности с высоким контрастом (`background-canvas` `#FAF5EA` + `surface-card` `#FFFDF7`), чёткие границы (`border-subtle` `#E7DFCF`, усиленные разделители `border-divider`/`border-header`) без размытия фона. Тема рассчитана на комфортную работу в течение всей смены на экране кухни, кассе и в плотных складских таблицах.

## Типографика
- **Интерфейсный шрифт**: `Google Sans` (`sans`) для навигации, заголовков, кнопок и подписей с системным фолбэком без засечек.
- **Табличные и технические данные**: `JetBrains Mono` (`mono`) с `font-variant-numeric: tabular-nums` для количеств ингредиентов (`г`, `мл`, `шт`), кодов поставок/партий/заказов (`#IN-`, `#LOT-`, `#ORD-`), времени и таймеров обратного отсчёта – чтобы цифры не скакали по ширине при обновлении.

## Сетка и отступы
- **Шкала отступов**: все внутренние и внешние отступы строятся по сетке `4px`/`8px` (`xs`–`xxxl`). Стандартные отступы карточек – `lg` (`16px`) или `xl` (`24px`); в компактных ячейках таблиц используется `sm` (`8px`) по вертикали и `md` (`12px`) по горизонтали.
- **Брейкпоинты адаптивности**: соответствуют стандартам Tailwind CSS – `640px` (`sm`), `768px` (`md`), `1024px` (`lg`), `1280px` (`xl`), `1536px` (`2xl`).
- **Каркас приложения**: фиксированная левая боковая панель на десктопе (`260px`) и нижняя навигационная панель с выдвижным меню «Ещё» на мобильных устройствах + липкая верхняя панель (`58px`–`64px`) + рабочая область (`max-w-[1440px]`).

## Глубина и тени
- **Чистая светлая тема**: слои разделяются в первую очередь границами `border-subtle`/`border-strong` и сдержанными тенями (`0 1px 2px rgba(38, 25, 29, 0.04)` для карточек; `0 8px 24px rgba(38, 25, 29, 0.08)` для выпадающих списков, шторок и модальных окон).

## Формы и скругления
- **Единая иерархия радиусов**:
  - Поля ввода, выпадающие списки и теги статусов: `rounded.md` (`10px`) или `rounded.sm` (`6px`) для компактных бейджей.
  - Основные и второстепенные кнопки: `rounded.lg` (`12px`).
  - Карточки дашборда, блюда и модальные окна: `rounded.xl` (`16px`).
  - Плавающие панели, поповеры и переключатели-пилюли: `rounded.xxl` (`24px`) или `rounded.full` (`9999px`).

## Компоненты
- **Иконки**: используются [**Rune Icons**](https://github.com/Runeicons/runeicons) (`runeicons-react`) исключительно в стиле **Normal (Outline)** с единой толщиной штриха `1.5px`–`1.75px` (`16px` в кнопках и бейджах, `20px` в навигации, `24px` в заголовках секций).
- **Кнопки**: минимальная высота `40px` (`44px` на кассовых и сенсорных экранах) для удобного нажатия на кухне.
- **Кастомные выпадающие списки**: меню рендерятся через портал в стиле `surface-card` с рамкой `border-strong`, радиусом `rounded.xl`, поддержкой клавиатуры (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`) и закрытием по клику снаружи – без системных `<select>` браузера.
- **Числовые поля со степперами**: объединяют кнопки `−`/`+`, выравнивание `tabular-nums`, единицу измерения и изменение значения прокруткой колёсика мыши без скролла всей страницы.
- **Мобильные жесты и шторки**: на сенсорных экранах шторки уведомлений, меню «Ещё», модальные окна (свайп вниз) и всплывающие тосты (свайп в любую из 4 сторон) отслеживают палец `1:1` через прямой `transform` с жёстким сопротивлением на краях и прерываемыми CSS-переходами, а также закрываются нажатием на фон или `Escape`.
- **Бейджи сроков и шкалы остатка**: всегда сочетайте цвет, иконку или текстовую метку (например, `"2ч 15м"` с бейджем `status-critical` и полосой остатка) – никогда не передавайте критичность только цветом.
- **Карточки блюд в стоп-листе**: приглушённый фон (`opacity-80`), неактивная кнопка заказа и явная метка с перечислением недостающих ингредиентов.

## Рекомендации и ограничения
- **Делать**: всегда отображать числовые остатки и таймеры с `tabular-nums` на контрастных непрозрачных поверхностях, а горизонтальную прокрутку таблиц ограничивать строго внутри скруглённой рамки.
- **Не делать**: не смешивать разные начертания иконок (`Fill`, `Duotone`, `Pixelated`, `Glass`) со стилем `Normal/Outline` в основном интерфейсе.
- **Не делать**: не обозначать просрочку или стоп-лист одним цветом без текста или иконки.
