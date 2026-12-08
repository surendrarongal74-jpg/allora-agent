"""Offline tests for rakazo-frontend-qa: viewport parsing and how findings become errors or warnings."""
import importlib.machinery
import importlib.util
from pathlib import Path
import unittest

HERE = Path(__file__).parent
loader = importlib.machinery.SourceFileLoader("frontend_qa", str(HERE / "rakazo-frontend-qa"))
spec = importlib.util.spec_from_loader(loader.name, loader)
qa = importlib.util.module_from_spec(spec)
loader.exec_module(qa)


def viewport(width, **findings):
    clean = {
        "name": "v", "width": width, "viewportWidth": width, "scrollWidth": width,
        "horizontalOverflow": False, "hasMainLandmark": True, "hasH1": True,
    }
    return {**clean, **findings}


class FrontendQaTest(unittest.TestCase):
    def test_parses_named_viewports(self):
        self.assertEqual(
            qa.parse_viewports("mobile:390x844, desktop:1440x900"),
            [{"name": "mobile", "width": 390, "height": 844}, {"name": "desktop", "width": 1440, "height": 900}],
        )

    def test_clean_page_has_no_findings(self):
        self.assertEqual(qa.summarize({"viewports": [viewport(390)], "crawl": {}}), ([], []))

    def test_sideways_scroll_is_an_error(self):
        errors, _ = qa.summarize({"viewports": [viewport(390, horizontalOverflow=True, scrollWidth=900)]})
        self.assertEqual(errors, ["v 390px: page scrolls sideways (scrollWidth 900 > 390)"])

    def test_small_tap_targets_are_errors_only_on_phones(self):
        target = [{"selector": "a", "width": 10, "height": 10}]
        phone_errors, _ = qa.summarize({"viewports": [viewport(390, smallTapTargets=target)]})
        desk_errors, desk_warnings = qa.summarize({"viewports": [viewport(1440, smallTapTargets=target)]})
        self.assertEqual(len(phone_errors), 1)
        self.assertEqual((desk_errors, len(desk_warnings)), ([], 1))

    def test_broken_links_and_dead_buttons(self):
        crawl = {
            "linksVisited": [{"url": "http://localhost/x", "status": 404}],
            "missingAnchorTargets": ["#gone"],
            "buttons": [{"text": "Save", "changedPage": False}, {"text": "Open", "changedPage": True}],
        }
        errors, warnings = qa.summarize({"viewports": [viewport(1440)], "crawl": crawl})
        self.assertEqual(errors, ["link http://localhost/x answered 404", "in-page link #gone has no target"])
        self.assertEqual(warnings, ["button 'Save' did nothing visible when clicked"])


if __name__ == "__main__":
    unittest.main()
