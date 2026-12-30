/* Templates: example documents to start from, written for this site. Their first pages are also
 * the pictures of the document types. Names, figures and dates in them are made up. */
import { newSection, readSections } from './document/draft.js';
import { PURPOSES } from './document/purposes.js';

const text = String.raw;
export const TEMPLATES = [
  {
    id: 'study-photosynthesis', purpose: 'study', theme: 'aesthetic', name: 'Topic revision notes', use: 'One topic with key terms, an example and a summary',
    title: 'Photosynthesis', text: text`
# What happens
Plants use light to turn carbon dioxide and water into glucose. Oxygen is released on the way.

$$\ce{6CO2 + 6H2O ->[light] C6H12O6 + 6O2}$$

# The two stages
| Stage | Where | What goes in | What comes out |
|---|---|---|---|
| Light reactions | Thylakoid | Light, water | ATP, NADPH, oxygen |
| Calvin cycle | Stroma | ATP, NADPH, carbon dioxide | Sugar |

# Key terms
- **Chlorophyll** is the green pigment that absorbs light.
- **Stomata** are the pores that let gases in and out.
- **Limiting factor** means the one thing holding the rate back.

# Example
A plant in dim light photosynthesises slowly. Adding carbon dioxide changes nothing, because light is the limiting factor.

# Practice questions
1. Why does the rate level off in very bright light?
2. Which stage needs water, and why?

# Summary
- Light reactions make the energy, the Calvin cycle spends it.
- Light, carbon dioxide and temperature can each limit the rate.`
  },
  {
    id: 'research-sleep', purpose: 'research', theme: 'academic', name: 'Short research paper', use: 'Abstract to references, ready for your own study',
    title: 'Sleep and recall in first-year students', text: text`
# Abstract
State the question, how you studied it, what you found and why it matters, in about 150 words.

# Introduction
Sleep is thought to support memory. This example asks whether students who sleep longer recall more words the next day. Replace it with your own question and the work it builds on.

# Methodology
Describe who took part, what they did and how you analysed it. This example compares two groups with a t statistic:

$$t = \frac{\bar{x}_1 - \bar{x}_2}{\sqrt{\frac{s_1^2}{n_1} + \frac{s_2^2}{n_2}}}$$

# Findings
| Group | Students | Words recalled | Standard deviation |
|:--|--:|--:|--:|
| Under 6 hours | 20 | 11.4 | 2.9 |
| 7 hours or more | 20 | 14.1 | 2.6 |

*Example figures, not real data.*

# Discussion
Say what the findings mean, what else could explain them and what the study could not show.

# Conclusion
Answer the question from the introduction in two or three sentences.

# References
1. Add each source you used here.`
  },
  {
    id: 'business-quarter', purpose: 'business', theme: 'professional', name: 'Quarterly report', use: 'The summary first, then the numbers and what to do',
    title: 'Third quarter review', text: text`
# Executive summary
Revenue grew by 8% and support costs fell. Two regions missed their targets. We recommend moving part of the marketing budget to them.

# Background
This report covers July to September. The figures are examples; replace them with your own.

# Findings
| Region | Revenue | Target | Difference |
|:--|--:|--:|--:|
| North | $420,000 | $400,000 | +$20,000 |
| South | $310,000 | $335,000 | -$25,000 |
| East | $275,000 | $260,000 | +$15,000 |
| West | $190,000 | $205,000 | -$15,000 |

# Analysis
South and West had fewer sales visits than planned. Where visits happened, they closed as many deals as the other regions.

# Recommendations
1. **Move budget** to South and West for one quarter.
2. **Fill the open sales post** in the West.
3. **Review the targets** in January.

# Conclusion
The quarter was sound overall. The gap in two regions has a clear cause and an affordable fix.`
  },
  {
    id: 'guide-server', purpose: 'guide', theme: 'technical', name: 'How-to guide', use: 'Requirements, numbered steps, code and fixes',
    title: 'Serve a folder on your network', text: text`
# Introduction
This guide shares a folder with other devices on your network using Python. It takes about five minutes.

# Prerequisites
- Python 3.8 or later
- A terminal
- Devices on the same network

# Step 1: Open the folder
\`\`\`bash
cd ~/Documents/shared
\`\`\`

# Step 2: Start the server
\`\`\`bash
python3 -m http.server 8000
\`\`\`

Python lists each request while the server runs. Press Ctrl+C to stop it.

# Step 3: Open it on another device
Go to your computer's address, followed by the port:

\`\`\`text
http://192.168.1.20:8000
\`\`\`

# Troubleshooting
| What you see | What to do |
|---|---|
| Address already in use | Choose another port, such as 8001 |
| The page does not load | Allow Python in the firewall |

> Anyone on the network can read the folder while the server runs.`
  },
  {
    id: 'ebook-writing', purpose: 'ebook', theme: 'ebook', name: 'Short ebook', use: 'A cover, contents and chapters to fill',
    picture: 1, // its contents page; the cover alone looks empty
    title: 'Writing every day', text: text`
# Introduction
Most people who want to write do not lack ideas. They lack a time and a place. This short book is about finding both.

# Starting small
Two hundred words take about fifteen minutes. That is little enough to do on a bad day, and enough to finish a first draft in a year.

## Choose a time
Pick a moment that already exists: after breakfast, on the train, before the house wakes up.

## Lower the bar
A page you dislike can be improved. An empty one cannot.

# Keeping going
You will miss a day. What matters is the day after.

## Keep a plain record
Note the date and the number of words. Seeing the row grow is a better reward than praise.

# Finishing
Read the draft once from start to end before you change a word. Then decide what the piece is about, and cut what is not.

# Conclusion
Write a little, often, and finish what you start.`
  },
  {
    id: 'meeting-weekly', purpose: 'meeting', theme: 'minimal', name: 'Team meeting', use: 'Who was there, what was decided, who does what',
    title: 'Website relaunch: weekly meeting', text: text`
# Meeting information
- **Date:** day, month, year
- **Present:** design, engineering, marketing
- **Apologies:** finance

# Discussion
- **Home page.** The new layout tests well. The menu is still too long on phones.
- **Launch date.** Marketing needs two weeks between the final copy and the launch.

# Decisions
- The menu is cut to four entries.
- The launch moves back by one week.

# Action items
- [ ] Design: shorten the menu by Tuesday
- [ ] Marketing: send the final copy by Thursday
- [ ] Engineering: test the forms on phones
- [x] Everyone: check the staff page`
  },
  {
    id: 'proposal-garden', purpose: 'proposal', theme: 'professional', name: 'Project proposal', use: 'The problem, the plan, the cost and the result',
    title: 'A garden for the school yard', text: text`
# Problem statement
The yard is paved from wall to wall. It floods in heavy rain, and pupils have nowhere quiet to sit.

# Objectives
- Give 300 pupils a green place to spend breaks
- Let rain soak away instead of flooding the gate
- Give science classes something to study

# Proposed solution
Replace a third of the paving with planted beds, two trees and benches. Pupils look after the beds with a teacher.

# Scope
Included are digging, soil, plants and benches. Lighting and the play area stay as they are.

# Implementation plan
| Phase | Weeks | Cost |
|:--|--:|--:|
| Design and permits | 4 | $1,500 |
| Paving and soil | 3 | $6,800 |
| Planting and benches | 2 | $3,200 |

# Expected outcomes
Less water at the gate, a calmer break and a garden that classes use every week. The figures are examples.`
  },
  {
    id: 'cheatsheet-statistics', purpose: 'cheatsheet', theme: 'technical', name: 'Formula sheet', use: 'Formulas, a table and short reminders on one page',
    title: 'Statistics cheat sheet', text: text`
# Formulas
| Measure | Formula |
|---|---|
| Mean | \(\bar{x} = \frac{1}{n}\sum x_i\) |
| Sample variance | \(s^2 = \frac{\sum (x_i-\bar{x})^2}{n-1}\) |
| Standard error | \(\mathrm{SE} = \frac{s}{\sqrt{n}}\) |
| z-score | \(z = \frac{x-\mu}{\sigma}\) |
| 95% interval | \(\bar{x} \pm 1.96\,\mathrm{SE}\) |

# Which test
| You compare | Use |
|---|---|
| Two means | t-test |
| Three or more means | ANOVA |
| Two categories | Chi-squared |
| Two measurements | Correlation |

# In Python
\`\`\`python
import statistics as st

data = [4, 8, 6, 5, 3]
print(st.mean(data), st.stdev(data))
\`\`\`

# Remember
- A small p-value does not mean a large effect.
- The median resists outliers, the mean does not.
- Correlation is not cause.`
  }
].map((template) => ({ ...template, text: template.text.replace(/\\`/g, '`').trim() }));

export const templateDraft = (template) => ({
  title: template.title, kind: PURPOSES[template.purpose].name, structured: true, notices: [], missing: [], sections: readSections(template.text)
});

export const blankSection = () => newSection({ level: 1 });
