export const sheetBasicDemoMeta = {
  highlight: '{26-56}',
  description:
    'highlight the trigger, SheetRoot composition, backdrop, content, handle, and close action',
  content: [
    '<TriggerButton onClick={() => sheetRef.current?.open()} />',
    '<SheetRoot ref={sheetRef} snapPoints={snapPoints}>',
    '  <SheetBackdrop clickToClose={true} />',
    '  <SheetContent>',
    '    <SheetHandle />',
    '    <ActionButton onClick={() => sheetRef.current?.close()} />',
    '  </SheetContent>',
    '</SheetRoot>',
  ],
};

export const sheetAutoHeightDemoMeta = {
  highlight: '{19-20,70,106,128-139}',
  description:
    'highlight fit sizing and the button that snaps to 80% of the viewport',
  content: [
    "const fitAndPercentSnapPoints = ['fit', '80%']",
    '<SheetRoot snapPoints={fitAndPercentSnapPoints} initialSnap={0}>',
    '  <ActionButton onClick={() => fitAndPercentSheetRef.current?.snapTo(1)} />',
    '</SheetRoot>',
  ],
};

export const sheetControlledDemoMeta = {
  highlight: '{24,29-42,55-56}',
  description:
    'highlight controlled state, the external trigger, and SheetRoot show/onShowChange wiring',
  content: [
    'const [show, setShow] = useState(false)',
    '<TriggerButton onClick={() => setShow(s => !s)} />',
    '<SheetRoot show={show} onShowChange={setShow} />',
  ],
};

export const sheetDirectionalDemoMeta = {
  highlight: '{76-81,95-98,124-129,144-149,223-227}',
  description:
    'highlight the right drawer, the logical start edge with RTL, and the top panel',
  content: [
    "<SheetRoot side='left' snapPoints={['fit']} />",
    "<SheetRoot side='right' snapPoints={['72%']} />",
    "<SheetRoot side='start' enableRTL={true} />",
    "<SheetRoot side='top' snapPoints={['fit']} />",
    "<SheetRoot side='bottom' snapPoints={['fit']} />",
  ],
};

export const sheetImperativeDemoMeta = {
  highlight: '{22,28-34,63-89}',
  description:
    'highlight the SheetRootRef and imperative open, close, snapTo, expand, and collapse calls',
  content: [
    'const sheetRef = useRef<SheetRootRef>(null)',
    'sheetRef.current?.open()',
    'sheetRef.current?.snapTo(0)',
    'sheetRef.current?.expand()',
    'sheetRef.current?.collapse()',
    'sheetRef.current?.close()',
  ],
};

export const sheetNestedScrollDemoMeta = {
  highlight: '{32,35-41,58-63}',
  description:
    'highlight the two snap points and the gesture binding on the native scroll-view',
  content: [
    "<SheetRoot snapPoints={['45%', '90%']}>",
    '<SheetNestedScrollContent>',
    '  {({ scrollGesture }) => (',
    '    <scroll-view main-thread:gesture={scrollGesture}>',
    '      {/* List rows */}',
    '    </scroll-view>',
    '  )}',
    '</SheetNestedScrollContent>',
  ],
};

export const sheetLayoutHighlights = {
  GestureFixedFooter: '{32-34,55,92-96}',
  Positioner: '{129-130,135-139,193-198}',
  SafeArea: '{40-45,49-50,63-67,124-130,181,196-199}',
  FoldableInsetSheet: '{47-50,70-73,83-85}',
  FoldableInsetContent: '{47-49,69-72,82-84}',
  FoldableInsetCloseButton: '{48-51,61-69,107,113}',
};
