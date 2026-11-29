package com.allora.pdfview

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** A PDF drawn with the system PdfRenderer; Android's WebView cannot show one. */
class AlloraPdfViewModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AlloraPdfView")

    View(AlloraPdfView::class) {
      Events("onLoadError")
      Prop("uri") { view: AlloraPdfView, uri: String -> view.load(uri) }
      OnViewDestroys { view: AlloraPdfView -> view.release() }
    }
  }
}
