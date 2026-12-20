# Test report

| Suite | Command | Result |
| --- | --- | --- |
| Backend API | `cd backend && npm test` | 35 passed |
| AI service | `cd ai && python -m pytest` | 22 passed |
| Data | `cd ai && python validate_data.py` | Valid, with a warning that the 100 labels are drafts |
| Ten scenarios | `cd ai && python demo.py` | `ai/results/demo_scenarios.md` |

| Case | Expected | Where it is tested |
| --- | --- | --- |
| Normal, Arabic and English | Right category, up to three technicians with reasons | `test_arabic_and_english_requests`, `test_api`, scenarios 1 to 7 |
| Ambiguous | No category, the customer picks from two options | `test_unreadable_text_asks_the_customer`, scenario 8 |
| Unavailable | A technician free tomorrow is left out of an urgent request | `test_a_perfect_score_never_overrides_eligibility`, scenario 9 |
| Nobody eligible | Empty list and a clear message | `test_empty_pool_gives_a_message`, scenario 10, `recommend.test.js` |
| AI service slow or down | The backend waits 3 seconds, then uses the old fixed ranking. Category is chosen by hand | `recommend.test.js`, `flow.test.js` |

The web app was also run from sign-in to payment with the AI service on: an Arabic AC request, the top three, a change of urgency and budget, booking, quotation, payment, and the admin approving a new technician.
