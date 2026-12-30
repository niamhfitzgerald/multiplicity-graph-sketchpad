# Changelog

## 1.8.5 (2026-12-30)

Four older faults, found while 1.8.4 was built: two in the warnings about the size of ε, a notice that came late, and tables that were too wide. For the same graph and settings no test result, weight, level, power or sample size has changed.

- Power tab: the warning about the size of ε now compares with an infinitely small ε, for any number of hypotheses, as the Sample size section has done since 1.8.4.
  - Up to 1.8.4 it compared with 1/1000000000 alone above 12 hypotheses. For families tested in sequence that value can still be too large. So a power that was too high could go without a warning, or the warning could name a value that was not small enough.
  - Example: families of 6, 5 and 5 hypotheses in sequence, Holm inside each, effects from 0.15 to 0.4, correlation 0.3, 883 patients per group. H15 has 99.8% power with ε = 1/1000 and 89.8% with 1/1000000000, and graphicalMCP agrees. Tested strictly in sequence it has about 80%, and base R agrees, with no graph and no ε. The warning now says so and names 1e-30.
  - It names a value only when every power with that value is within 0.5 percentage points of the power with an infinitely small ε. When no value is small enough, it gives the power and names none. With a long chain of hypotheses that pass level back, 1e-30 can lose power in the quick arithmetic. The warning then shows that too.
  - With 12 hypotheses or fewer, some changes between 0.5 and 1 percentage point went without a warning. They have one now.
  - The warning rounds a power as the table above it does. Up to 1.8.4 the two could differ by 0.1.
- Two ε variables with different values, such as ε1 = 1/1000 and ε2 = 1/100: up to 1.8.4 the warnings in the Test and Power tabs set both to the same small value. That changed the ratio of the shares too, and the ratio is the user's choice. So a warning could be wrong: where only the ratio mattered, it said that a hypothesis was rejected only through the small share that ε passes on early. The variables now keep their ratio, and a warning names a value for each, such as "set ε1 to 1/2000000000 and ε2 to 1/1000000000". The Sample size section names them in the same way. An ε above 1/100 counts as a share the user chose, as before: it is left as it is, and gets no warning.
- After a finished run or search, a change of Simulations shows at once that the result is out of date, in the Power tab, the Sample size section and the Optimise tab. Up to 1.8.4 the notice waited for the next change somewhere else in the panel.
- Test tab: during a test a long name, such as "Progression-free survival" or "Hospitalisation", or a long level made the table wider than its panel, on a wide screen too, and the end of the Status column was cut off. A table that would be cut off now has less space between its columns. If that is not enough, each name goes on a line of its own above the rest of its row, so that no word is broken. The table of adjusted p-values does the same, and in the table of orders a long order goes on to the next line. In Firefox a wide table no longer makes the lines of text around it wider. A table that fits looks as before.
- User guide: what a warning says when no value is small enough, with two ε variables, and with an ε above 1/100; and how exact the second power is. Under Sample size the points on ε come after the general ones. README: ten checks in the engine suite call R.
- GitHub's automatic checks: the Engine job may take 45 minutes, up from 25, and the Browser job 60, up from 30.
- An independent review of the candidate, in two rounds, found no wrong number from these changes. It found that the page could jump near its end while a table was measured (seen in WebKit, Safari's engine, set to a phone), that a status could sit against the edge of its section, that the warning and the table above it could differ by 0.1, that a line in the guide was not true for an ε above 1/100, and gaps in the checks for the warning. All of these are fixed.
- Tests: engine checks 111 (the powers of the example, against strict testing in sequence, graphicalMCP and base R) and 112 (two or three ε variables: their ratio, the values as the warnings write them, and the hypotheses that the Test tab's warning names, against exact fractions); browser checks 164 (the notice), 165 (the warning in the Power tab), 166 (two ε variables, in all three places) and 167 (the tables). Self-tests: 204, as before.

## 1.8.4 (2026-12-29)

A warning when the size of ε changes the number of patients, and two small fixes (plan of 28 December 2026). For the same graph and settings no test result, weight, level, power or sample size has changed.

- Sample size section: a warning after the search when the number depends on the size of ε. It gives the number found, the number with a smaller ε, and the value to set.
  - ε is 1/1000 unless it is changed. For families of hypotheses tested in sequence, the small share it passes on early can make the number of patients too small. Up to 1.8.3 the section gave no warning.
  - Example: families of 6, 2 and 2 hypotheses in sequence, Holm inside each. The effect is 0.3 for each hypothesis and 0.2 for H4, the correlation is 0.5, and the target is 80% power to reject H7 or H8. The search finds 340 per group with ε = 1/1000 and 414 with ε = 1/1000000000. With 340 per group the power is 80.1% and 69.8%. graphicalMCP agrees.
  - At the number found, the first 10,000 trials are tested again with ε infinitely small (Bretz et al., 2009, section 3.3): a hypothesis that holds only a share that ε passed on early cannot be rejected, however small its p-value is. The app keeps each weight as a number times a power of ε for this, so nothing is rounded to 0. Several ε variables become small in proportion.
  - If the power to succeed moves by 0.5 percentage points or more, the limit of the warning in the Power tab, the app searches again with ε = 1/1000000000. If that is still too large at the number it finds, it searches with 1e-30. P-values fall fast as the number of patients grows, so a value that is small enough at one number may not be at another.
  - If 1e-30 is too large as well, the warning names no value. It gives the number for an infinitely small ε, or says that the target is not reached, as when an earlier hypothesis has no effect.
  - The first number is on the page while the app searches again, and Stop keeps it. If the second number is the same, there is no warning.
  - It is for the Bonferroni test, and for a value of ε up to 1/100. The R code and the SAP text describe the graph with the ε that was typed, as before.
- Power tab: with a gain function from the Optimise tab and no hypothesis ticked under "Define success", the results had the line "Success (undefined of ) 0.0%", and a run kept for comparison had 0.0% under Success. The line is gone, and the kept run has a dash. Only this label was wrong, not the powers or the expected gain. It had been there since 1.3.0.
- Test tab on a phone: during a test the table was wider than its panel, and the end of "Not rejected" was cut off. On a screen up to 640 px wide there is now less space between the columns, and the status text is slightly smaller. Where one line is too short for the status, it goes on two or three. With long names or many hypotheses its end can still be cut off on a phone, by much less than before. Nothing changes on a wider screen.
- User guide: the lines on ε name the Sample size section, and say that the Compare and Optimise tabs give no such warning. README: nine checks in the engine suite call R.
- An independent review of the candidate, in three rounds, found that the second number could itself be too small when the effects differ, and that small shares of the user's own could be taken for ε. It also found that the section's title went on saying "searching", that the warning could go without the notice that the result is out of date, and that the p-value boxes were squeezed on a small phone. All are fixed.
- Tests: engine checks 106 to 110 (the test for an infinitely small ε, against strict testing in sequence and against exact fractions with ε = 1e-400; the example above, with its four powers against graphicalMCP; families whose effects differ, against strict testing in sequence with no graph and no ε; the steps of the search on 100 random graphs; no warning for a template with effects of 0.3 and correlation 0.5); browser checks 160 and 161 (the warning, where it shows and where it does not, and the page while the app searches again), 162 (the success line) and 163 (the table on a phone). One new self-test: the example above, and three more. Self-tests: 204.

## 1.8.3 (2026-12-28)

A warning when the size of ε decides a result, safe arithmetic for a small ε, and graphicalMCP 0.3.1 (plan of 28 December 2026). For the same graph no test result, weight, level or power has changed, apart from the graphs named under "Quick arithmetic".

- Test tab: a warning after the Bonferroni test when a result depends on the size of ε.
  - ε is the number 1/1000 unless it is changed, as in gMCP. So a hypothesis at the end of an ε edge has a small level before its turn. With families of hypotheses tested in sequence, it could be rejected although the family before it was not complete. Up to 1.8.2 only the help under Variables mentioned that small share.
  - The app now also runs the p-values with a smaller ε, and the warning names each hypothesis whose result changes. It says which value to set: 1/1000000000, or 1e-30 when a p-value is so small (below about 1e-11) that it would still pass early. The graph with ε is a valid procedure at any size, so the error rate was controlled before too.
- Power tab: the same for powers. The first 10,000 simulated trials are tested again with the smaller values of ε. If the power of a hypothesis, or of the success rule, moves by 0.5 percentage points or more, a warning gives the largest change.
  - Against Grayling et al. (2027), Table 1, p. 5, families of 6, 2 and 2 hypotheses in sequence read up to 10.7 points too high with ε = 1/1000. With ε = 1/1000000000 all 72 numbers of the table agree within 0.34 points.
- The default stays at 1/1000. The warnings show with Plain language off, for a value of ε up to 1/100; a larger one is a share the user chose. They are not worked out for the Simes and parametric tests or in the Sample size section.
- Quick arithmetic: the Power tab, the sample size search, Compare, the closed tests and the intersection weights use rounded numbers. These now keep about 15 correct figures, for ε as small as 1/1000000000, and as small as 1e-30 with up to 12 hypotheses.
  - The update of the graph divides by 1 minus a product. When level is passed back and ε is small, that product is very close to 1. Up to 1.8.2 the difference lost its digits, and below 1e-12 it was read as 0. The divisor is now added up from the graph's own weights, with nothing subtracted.
  - Affected with ε = 1/1000, in every version up to 1.8.2: graphs that pass level back through a long chain of ε edges, such as improved fallback II with six or more hypotheses, in the closed tests (Simes and parametric), the Power tab and the sample size search. It depended on the order in which the hypotheses are listed.
  - Level was mostly lost: one weight was 0.17 in place of 1. From seven hypotheses a closed test could also give an intersection about 2.5% too much level, so that a hypothesis was rejected at p = 0.0256 with α = 0.025. With a smaller ε typed in, more graphs were affected, and an intersection could get more than ten times its level. The error rate was not controlled in those cases.
  - The Bonferroni test in the Test tab uses exact fractions and was right. No template was affected at its own values.
- SAP text: the sentence on ε said that decisions can differ from the infinitesimal procedure "only when a p-value lies very close to a critical value". They can also differ when a p-value is smaller than the small level passed along an ε edge, and the text now says so. It names gMCP only when ε is 1/1000, gMCP's own value. When ε is only in an initial weight, or above 1/100, the text names it as a parameter like any other, not as an infinitesimal weight on an edge.
- R code: graphicalMCP and gMCP use the same rounded update as the app did. When their rounding changes the graph's weights, a comment in the code for either package says that R's results can be wrong. graphicalMCP also warns about a transition weight below 1e-6; where its results are right all the same, a comment says that the warning is expected.
- Variables (Graph tab): the help says to type a smaller ε, such as 1/1000000000, for families tested in sequence. It and the Help dialog say that ε is 1/1000 unless it is changed.
- graphicalMCP 0.3.1 (CRAN, 8 December 2026) is the version named in About. The comment in the Sample size R code says that versions before 0.3.1 do not finish at a power of exactly 1; the code itself is as before. The engine suite and the R scripts pass with 0.3.1.
- About lists Grayling et al. (2027).
- GitHub's automatic checks now run `R/validate-literature-1.4.35.R` too, and the R job may take 60 minutes, up from 40.
- User guide: a paragraph on families tested in sequence, with what to type for a p-value of 0. README: "Not covered" no longer lists the simultaneous confidence intervals of 1.5.0 and the sample size of 1.6.0, and the number of checks that call R is brought up to date.
- An independent review of the candidate, in two rounds, found the fault in the quick arithmetic, the p-values that a value of 1/1000000000 still passes early, the sentence in the SAP text, an R comment that was not true for every graph, and a warning that stayed after "Replace variables with their values". All are fixed, and its points on the tests are taken.
- Tests: engine checks 99 to 105 (the 72 numbers of the paper's table; the rounded update against exact fractions, for ε down to 1e-30, and against 1.8.2's own update where that was right; the copy of a graph with a smaller ε; the hypotheses the warning names, on 4,000 random sets of p-values; the comments in the R code, with the code run in R; the SAP sentence); browser checks 157 and 159 (both warnings, where they show and where they do not, and the powers of 1.8.2) and 158 (About and the Sample size R code). One new self-test: families of 3, 3, 2 and 2 hypotheses in sequence at both sizes of ε. Self-tests: 203.

## 1.8.2 (2026-12-24)

Beamer frames with a long title (plan of 23 December 2026). For the same graph, no test result, weight, level or power has changed.

- Beamer: a frame with a long graph title now fits the slide. The frame title is the graph's title, and Metropolis sets a long title on two or three lines. Each line after the first takes 16.1 pt of the slide, on 4:3 and 16:9 alike.
  - Up to 1.8.1 the frame left room for a title of one line only. With a title of 106 characters (two lines), 53 of 132 frames of the templates ran past the foot of a 4:3 slide and 102 of a 16:9 slide, by up to 15.8 pt. With 120 characters (three lines on 4:3), 80 ran past a 4:3 slide, by up to 31.9 pt. Frames with descriptions had done this since 1.4.21, and frames with round circles since 1.8.0.
  - A frame that LaTeX measures now measures the frame title too, as the theme sets it, and takes each line after the first off the room for the picture. With a title of one line the room is as before.
  - The estimate that decides which frames to measure allows for a long title too. It counts a line of title as 40 characters on 4:3 and 50 on 16:9 (Niamh's choice, 23 December), so a frame near the foot of the slide with a long title is measured as well.
  - A title with text pdflatex cannot print, such as Chinese, Japanese or Korean, makes the frame measured, as such text in the labels has done since 1.8.1. These characters are wider, so such a title wraps at about 29 characters on 4:3.
  - A frame with a title of 40 characters or fewer, in letters pdflatex can print, is written as before. In a measured frame only the lines that set the room and the name of the kept scale change, and they give the same slide. The default title, "Graphical multiple testing procedure", has 36 characters.
- User guide: the beamer line says a long title that takes two or three lines on the slide is allowed for.
- An independent review of the candidate found two faults, both fixed (Niamh's choices, 23 December). LaTeX kept a measured frame's scale under a name made from its pictures and captions, so the same graph with two titles in one document shared one scale, and the second frame could run past the slide; the title is now part of the name. A frame with a Chinese, Japanese or Korean title and Latin text elsewhere was not measured; such a title now makes it measured. Its points on the tests are taken: check 98 now checks the estimate against numbers written in the check, so a wrong line height or count fails it.
- Tests: engine check 98 (it runs a copy of 1.8.1's beamer export against the new one: measured frames change only in the lines that set their room and the name of their scale; frames the estimate now finds too big, or with a title pdflatex cannot print, are measured, with the same pictures and captions; every other frame is byte for byte as before; the estimate matches one written in the check from 1.8.1's, with 16.1 pt a line and 40 and 50 characters a line; two titles give two scales); browser check 156 (graph titles of 106 and 120 characters typed in the Graph tab; where pdflatex and Metropolis are installed, the frames compile on 4:3 and 16:9 with no overfull box, and so do a frame left unmeasured with a long title and the same graph with two titles in one document; a measured frame with the default title gives the same slide as 1.8.1). The 1.4.21 engine check reads the new lines that set the room. Self-tests: 202.

## 1.8.1 (2026-12-23)

Four older faults, found while 1.8.0 was being built and by its review (plan of 19 December 2026). For the same graph, no test result, weight, level or power has changed.

- TikZ: a graph title that wraps so a line starts with "[" now gets {} in front of it, so pdflatex runs. Up to 1.8.0 such a title stopped pdflatex with "Unknown function", since LaTeX read the bracket as a length after the line break (since 1.4.18). This covers the TikZ picture, the steps picture and graphs side by side. Other titles are written as before.
- Matrix tab: a weight or transition below 0 or above 1, or a diagonal that is not 0, now has a red border and fill, in an entangled graph's tables too. So does a locked cell (locks shown from the Optimise tab) with such a value, or with a value that is refused. The correlation tables in the Power, Optimise and Test tabs show the red border for a correlation outside -1 to 1. Up to 1.8.0 these boxes were marked, but the red never showed.
- Beamer: a frame too big for a 4:3 or a 16:9 slide is now scaled down to fit, as frames with descriptions already were.
  - Up to 1.8.0, frames without descriptions or round circles were written at the graph's own size, so a large graph ran off the slide.
  - With their own labels this happened to Cavender et al. Fig. 2, the cycle, efficacy and safety, Maher et al. supplementary Fig. 1b, Xi and Brockmann Fig. 1 and several entangled graphs. With p-values it also happened to the Holm graph made from "Holm for any m".
  - Graphs side by side were scaled to an estimate of 11 cm, about 2 mm wider than a 4:3 slide's line. They now fill the room on the slide, so some come out a little larger.
  - An estimate of the picture and the caption decides which frames are scaled. LaTeX measures those frames and scales them to fit. Their pictures are drawn as before. A frame with text pdflatex cannot print, such as Chinese, Japanese or Korean, is always measured.
  - Frames well inside the slide are written as before. A frame close to the edge may be measured too. LaTeX then leaves it at its own size, or shrinks it by a few per cent.
  - Every measured frame, those with descriptions or round circles included, is now measured once, on its first overlay, so it compiles much faster. Measured on every overlay, Maher et al. supplementary Fig. 1b with seven steps took 14 s; it now takes about 3 s.
  - A measured frame that LaTeX leaves at its own size is now centred. Up to 1.8.0 a frame with descriptions or round circles that fitted sat at the left of the slide.
- Graph tab, Keep circles round: when two group bands on the drawing touch or overlap, a line under the tick says "Two group bands overlap." Its **Spread out** button moves every hypothesis away from the graph's centre, by the smallest step that clears the bands, and the arrows' curves with them, as one Undo step. Nothing moves until it is pressed. If one group lies between the hypotheses of another, spreading cannot separate them, and the line says to drag them apart. A screen reader reads the line with the tick. Up to 1.8.0 nothing showed, and Arrange separated the bands only with Line and Column.
- User guide: the beamer line now says any frame too big for the slide is scaled down, and the Keep circles round line describes Spread out.
- An independent review of the candidate found two faults, both fixed. A measured beamer frame left at its own size sat at the left of the slide, as frames with descriptions had since 1.4.21. Spread out did not move the curves of an entangled graph's other components. Its points on compile time, on text pdflatex cannot print and on the line for screen readers are taken (Niamh's choices, 23 December).
- Tests: engine checks 96 and 97 (97 runs a copy of 1.8.0's beamer export against the new one: frames that fit unchanged, frames too big scaled with the same pictures, measured frames with the same pictures and captions); browser checks 152 to 155 (154 also compiles a measured frame that fits and checks it is centred). The browser check of the Help and self-test dialogs now waits up to 60 s for its click on the self-test, as the later self-test check does, since the checks keep the page busy. One self-test, and the browser checks of 1.4.20, 1.4.21 and 1.4.24, now read a beamer frame that is measured, since their frames are too big for the slide. Self-tests: 202.

## 1.8.0 (2026-12-19)

Five fixes from Niamh's list, and three small points left from 1.7.1 (plan of 18 December 2026). For the same graph, no test result, weight, level or power has changed.

- **Self-test** (the footer button, or More, then Run the self-test): the dialog now opens at once and says "Running the checks. This can take several seconds. The page will not respond until they finish." The results replace that line. Up to 1.7.1 nothing happened for several seconds after the click.
  - A second click while the checks run is ignored. Up to 1.7.1 it ran them all again.
  - A click or tap on the backdrop, or Enter or Esc, while the checks run no longer closes the results as they appear. While they run, the focus is on the first line.
  - Screen readers read out the result line.
- Self-test results: "✓ Pass" and "✕ Fail" stay on one line, and every check's name starts at the same place. Up to 1.7.1 a long name pushed the word "Pass" onto a second line on most rows.
- Weight boxes now say what is wrong (Niamh's choices, 18 December).
  - An empty box is refused: "A value is required. Type 0 for none." The old value stays. Up to 1.7.1 an empty box set a hypothesis's weight to 0, or deleted an arrow, with no message. To remove an arrow, select it and press Delete, as before.
  - A value the page cannot read is refused: "Could not read this. Type a decimal or a fraction, such as 0.25 or 1/3." Up to 1.7.1 the box only turned red.
  - A word typed in a box that is not a Greek letter, such as "ghh", still becomes a variable set to 1/2. It now gets an amber line under the box (on the drawing, a message in the hint), and a warning under the drawing while the variable is in use. Up to 1.7.1 the graph showed as valid with no message.
  - Greek letters and their names get no line, with or without a number after them, such as ε, gamma, γ1 or eps2: they are the usual way to make a variable. The variables of a template, a saved file or a share link get no warning either.
  - A refused value no longer adds a variable. Up to 1.7.1 a refused value such as "ghh+" left "ghh" in the Variables list and in saved files.
  - The message goes under the box in the side panel, under the table in the Matrix tab, and under the editor on the drawing. The editor stays open; Esc cancels. Screen readers are told which box the message belongs to.
  - In the clinician view the messages say "share" or "fraction", as the boxes there are labelled.
  - Boxes covered: a hypothesis's weight, every transition weight, an entangled graph's c and each component's weights and transitions, the variables, and α. For α the message shows in the hint on the drawing, and the old value stays. Screen readers read it too.
  - In the Matrix tab a refused cell now has a red border. Up to 1.7.1 the red border never showed there.
- Help: a last line, "Questions, or a fault to report? Email Niamh Fitzgerald at niamhfitzgerald@btinternet.com." The address opens the reader's own mail app, with the subject "Multiplicity Graph Sketchpad" and the version. The quick start ends with the same line. Nothing is sent from the page.
- Graph tab, **Shape**: a new tick, **Keep circles round**, shown with **Circles**. Ovals stay the default (Niamh's choice).
  - With the tick, a long label wraps onto two or three lines inside its circle, and every circle has the same size, the size the longest label needs. A label breaks between words, after a hyphen, or between characters in Chinese, Japanese and Korean.
  - It shows on the drawing, in Test mode and presentation mode, and in every picture and export: PNG, SVG, the steps picture, graphs side by side, Compare, TikZ and beamer.
  - In TikZ and beamer, LaTeX measures the labels, so every circle comes out the same size. Beamer frames with such circles are spread out a little (1.25 to 1.7 times), so no arrow weight sits on a circle or its caption. TikZ pictures with such circles and descriptions are spread out in the same way, so no description hides a weight and group bands stay apart. The Export tab says so.
  - It is saved with the graph, in share links and in Undo. Templates and Clear graph turn it off, as they do the shape.
  - With the tick off, every picture and export is as in 1.7.1, apart from the "[" fix below.
- TikZ and beamer: a label or description line that starts with "[" now gets {} in front, so pdflatex runs. Up to 1.7.1 a description line such as "[ITT population]" stopped pdflatex, since LaTeX read the bracket as a length after the line break (Niamh's choice; the fault dates from 1.4.21). Labels that wrap inside round circles get the same fix.
- Simes within groups:
  - SAP text: the procedure sentence now says the positive dependence is needed "within each group", as for Simes within groups, Bonferroni between.
  - Plain language: the sentence on how the closed test works now describes this test. A combination whose questions are all in one group is checked with a Simes test; any other combination is confirmed only if one of its p-values is no bigger than its share. The results within each group must not be negatively related. Up to 1.7.1 it used the weighted Simes sentence.
- How to cite: with Simes within groups, Bonferroni between, the sentence for a paper now cites "(Bretz et al., 2009, 2011; Lu, 2016)", and Lu (2016) is in its references. The test's adjusted p-values are Lu's (2016, eqs. 2 and 3, p. 4042). This changes the choice made in 1.7.0, where the sentence was as for the other Simes tests.
- User guide: two lines on closed tests (Sample size, and the beamer frames step by step) now read "any Test type except Bonferroni". Up to 1.7.1 they named only some of the tests.
- Quick start: a new section, "How do I…?", after the six steps. Nine common tasks each have a few words and a picture of the page, with numbered rings on the places to click: start from a template, add a hypothesis, connect two hypotheses, change a weight, type the p-values and run the test, step through the test, download a picture, share a link or save a file, and present to a clinical team.
- An independent review of the candidate found no change with the tick off: 4,094 outputs match 1.7.1 apart from the version. Its points on the variable warnings, TikZ with round circles and descriptions, "[" after a line break, the self-test keys and the α message are taken (Niamh's choices, 19 December). Very long labels (about 300 characters) are slow with the tick on; that is left.
- Tests: browser checks 141 to 151; browser check 89 now also checks the new section's pictures, ring numbers and button names; the engine's SAP check reads the new sentences. Self-tests: 202.

## 1.7.1 (2026-12-18)

One fault found by the release checks for 1.7.0 (Niamh's choice, 16 December). No result or number has changed.

- Test tab, **Test type**: on a phone held upright, the menu now stays inside its box. In 1.7.0 it was as wide as its longest name, "Simes within groups, Bonferroni between", and ran up to 20 pixels past its box on an iPhone 13. The note under the menu ran to the box's edge too. It now wraps inside the box.
  - On a phone, the closed menu may cut that name short. The list that opens shows every name in full.
  - On a computer the menu is as before.
- Tests: browser check 140 checks the menu with touch at 390, 360 and 320 pixels wide, and at 1400 and 1024 pixels. Self-tests: 202.

## 1.7.0 (2026-12-16)

A new test type, **Simes within groups, Bonferroni between** (plan of 16 December 2026). It sits beside Simes within groups, which is unchanged. No result the app gave before has changed.

- Test tab, **Test type**: the new entry, fourth of five. For each intersection hypothesis, it applies the weighted Simes test within each group and combines the groups by Bonferroni (Bretz et al., 2011, eq. 8, p. 907). The adjusted p-values follow Lu (2016, eqs. 2 and 3, p. 4042). A hypothesis with no group is tested by Bonferroni. Groups are set as before, in each hypothesis's panel, and changing a group restarts the test.
  - It never rejects less than Simes within groups, which uses the Simes test only when every hypothesis of an intersection is in one group (gMCP's `simes.on.subsets.test`). It never rejects more than the weighted Simes test.
  - Example: simple successive I, groups {H1, H2} and {H3, H4}, p = (0.012, 0.010, 0.001, 0.001), α = 0.015. The new test rejects all four (adjusted p 0.012); Simes within groups rejects none.
- Power tab, Sample size and Compare use the new test when it is chosen, with each graph's own groups.
- Warnings: a negative correlation counts only within a group, and the two-sided line says "in a group", as for Simes within groups.
- R code for graphicalMCP (Test tab, Power tab and Sample size): `test_groups` with `"simes"` for each group and `"bonferroni"` for hypotheses with no group, and a comment naming the test. This is graphicalMCP's own test, so there is no warning note.
- R code for gMCP: gMCP 0.8-17 has no such test (Lu, 2016, p. 4041), so the code builds the graph with no test call and points to the graphicalMCP code. The Export tab's description says so.
- SAP text: the procedure sentence names the test and says the positive dependence is needed within each group. A Technical details paragraph describes eq. 8, the level, Lu's adjusted p-values and the condition within each group. Lu (2016) is in the references. The sentence for a paper is as for the other Simes tests.
- Plain language: the sentence on how the closed test works says each group is checked with a Simes test, and that the results within each group must not be negatively related.
- Beamer frames: the first caption reads "Tested as a closed test with weighted Simes tests within groups, combined by Bonferroni, for every intersection hypothesis."
- Export tab, graphicalMCP description: with the new test it says the call uses `test_groups`, graphicalMCP's own version of the test, so the results match. With Simes within groups it now names graphicalMCP's grouped test as the Sketchpad's Simes within groups, Bonferroni between. Up to 1.6.1 it was called "stronger than the Sketchpad's".
- About: the notes on Bretz et al. (2011) and Lu (2016) name the new option. Lu (2016) has its DOI.
- Saved files and share links keep the new test. Version 1.6.1 or earlier opens such a file with the Bonferroni test, since it does not know the type. The user guide says so.
- Checks: Lu's worked example (p. 4042: the 15 intersection p-values and the adjusted p-values 0.02, 0.01, 0.022, 0.022); the separating example; a Holm for four example that separates all four Simes and Bonferroni options; on random graphs, the order weighted Simes ≤ new test ≤ Simes within groups ≤ Bonferroni for every intersection. An independent implementation agrees to 1e-12 on 500 random graphs, with and without upscale. The familywise error rate under the global null stays at alpha with negative correlation between groups. In R, graphicalMCP 0.3.0's `graph_test_closure()` with `test_groups` gives the same adjusted p-values to 1e-9 on 300 random graphs, and the exported code gives them too. graphicalMCP's `graph_calculate_power()` agrees with the Power tab within simulation error.
- An independent review checked the method against both papers and found no error. Its points on the SAP sentence, the checks, the plain-language sentence, the Export tab description, the entangled gMCP comment and the beamer caption are taken.
- Tests: five self-tests, seven engine checks, three browser checks. Self-tests: 202.

## 1.6.1 (2026-12-16)

One wording point from the 1.6.0 review (Niamh's choice, 16 December). No number the app shows has changed.

- Power tab, **Sample size**, and the SAP text's **Sample size** paragraph: with an allocation ratio other than 1, the treatment group now reads "on each treatment arm", for example "134 on control and 268 on each treatment arm". Up to 1.6.0 it read "on treatment", which could be taken as the total over several arms against a shared control. The number was always per arm.
- User guide: the same words in the Sample Size section.
- Tests: browser checks 134 and 135 and the engine's SAP check read the new words. Self-tests: 197.

## 1.6.0 (2026-12-15)

Sample size for a graph (stage 4 plan of 10 December 2026, part B). No test result, weight, level or power the app shows has changed.

- Power tab, with Plain language unticked: a new closed section, **Sample size**, above the R code. It finds the smallest number of patients per group whose simulated power to succeed reaches a target, with the test set in the Test tab (Bonferroni, weighted Simes, Simes within groups or parametric, and entangled graphs) and the Power tab's correlations, success rule and number of simulations.
  - For each hypothesis, enter its standardised effect (0 for no effect) and the share of patients it is tested on. Enter the allocation ratio, treatment to control, and the target power. With a ratio other than 1, n is the control group and each treatment group is the ratio times n, rounded up.
  - Each test statistic has mean d√(n f), with f the share of patients times r/(1 + r), as in gMCP's `sampSize()` (mean `effSize * sqrt(n) * esf`, with esf = √f).
  - The search runs on the Power tab's own simulated trials (seed 2009), the same at every n. Every test the Power tab runs rejects at least as much when p-values fall, so power never falls as n grows, and the smallest n is exact for those trials. A progress line and a Stop button show while it runs.
  - The result gives n, the power to succeed at n and at n − 1 with standard errors, a range of n that allows for simulation error, each hypothesis's power on its own at n, and a small chart of power against n. Power below the target is never rounded up to it (79.995%, not 80.0%).
  - **Use in the Power tab** fills the power-alone boxes for that n, so Run simulation counts exactly the same successes. A power alone that would round to 100% is written as 99.9999999999, since the box takes values below 100.
  - A negative effect, a share of 0, a ratio of 0 or less and a target outside 0 to 100% are refused with a message. A target that cannot be reached by 1,000,000 per group says so. Closed tests work for up to 10 hypotheses.
  - The inputs are not saved with the graph or in its link, like the Power tab's own inputs. A change to the graph (a renamed hypothesis too), the test or a setting marks the result as out of date.
- R code, in the section: graphicalMCP's `graph_calculate_power()` at n and n − 1 with the test, correlations and success rule (gMCP's `calcPower()` for an entangled graph), printed whole. `power_marginal` is kept just below 1 with `pmin()`, since at exactly 1 graphicalMCP 0.3.0 simulates p = 0 and its Bonferroni test does not finish. For the Bonferroni test also gMCP's `sampSize()`, with a comment that it needs Java, uses its own random numbers and is a rough check.
- SAP text: after a search, a **Sample size** paragraph before the conclusions. It names n, the target, the power at n and n − 1, the success rule, the effects, any share below 100%, the ratio, the correlation, the number of simulated trials, the seed, z-tests and the range. With two-sided p-values it adds a bracket to check that one-sided tests match the planned analysis. Without a current search the SAP text is unchanged.
- About: sample size leaves "Not covered", with a line on what the Power tab gives. New references: Senn and Bretz (2007), Lafaye de Micheaux et al. (2014). Help lists the new section.
- Checks: the search against the exact z power for one hypothesis (n 63, 234 and 393), against Lafaye de Micheaux et al. (2014, Table 1, p. 390; Bonferroni and parametric at correlations 0, 0.5 and 0.9, printed for two-sided 0.05) and Senn and Bretz (2007, p. 169; 14 per group), and on 60 random graphs against a direct count. In R, graphicalMCP 0.3.0 and gMCP 0.8-17 agree within two standard errors, and gMCP's `sampSize()` gives the same n on the example graph (177 per group).
- Tests: three self-tests, six engine checks, browser checks 134 to 136. Self-tests: 197.

## 1.5.2 (2026-12-15)

One fault found in the release checks for 1.5.1 (11 December; Niamh's choice, a fix in 1.5.2). No test result, bound, weight or level the app shows has changed.

- Test tab, **Simultaneous confidence intervals**: a change to an estimate, a standard error, a null value, the direction, the distribution or the degrees of freedom now turns the Undo button on straight away. Up to 1.5.1 each change made an undo step but left the Undo and Redo buttons as they were. On a fresh page Undo stayed grey (Ctrl+Z still worked), and Redo could stay on with nothing to redo.
- Tests: browser check 133. Self-tests: 194.

## 1.5.1 (2026-12-10)

Two points from the independent review of 1.5.0 (Niamh's choices, 10 December). No test result, bound, weight or level the app shows has changed.

- R code for gMCP, Bonferroni test: with "Upscale weights" ticked, the code no longer passes `upscale = TRUE`. The box has no effect on the Bonferroni graph, and graphicalMCP has no such option, so up to 1.5.0 gMCP could reject more than the app and graphicalMCP on a graph that is not alpha-exhaustive (for example the fallback with p = 0.015, 0.4, 0.001: H1 and H3 against H3 only). A comment line says why it is left out. The simultaneous confidence bounds are now given with the box ticked too. The closed tests (Simes and parametric) are unchanged.
- SAP text: the Reporting bracket now ends "they may show more when every hypothesis is rejected". With every hypothesis rejected a bound can still equal its null value.
- Tests: the R-code self-test covers the box; browser check 132. Self-tests: 194.

## 1.5.0 (2026-12-10)

Simultaneous confidence intervals for the Bonferroni graph (stage 4 plan of 10 December 2026, part A). No test result, weight or level the app shows has changed.

- Test tab, with Plain language unticked: a new closed section, **Simultaneous confidence intervals**, last in the tab. For each hypothesis, enter the estimate, its standard error and a null value (0 if blank). Choose lower or upper bounds, and the normal or the t distribution with one number of degrees of freedom.
  - The **Implied p** column shows the one-sided p-value each estimate and SE give. **Use these p-values in the test** fills them into the p-value table.
  - An amber warning names both sets of rejections when the implied p-values would change the test's decisions.
  - Once the test has finished (Run test, or the end of a step-through), a second table gives each hypothesis's result, the level of its marginal bound and its simultaneous bound (Strassburger and Bretz, 2008, eq. 10; Bretz et al., 2009, section 3.2). Not part way through a test, and not in What if.
  - **Copy table** copies the inputs and the bounds as text and as a table for Word.
  - For the Simes and parametric tests, two-sided p-values and entangled graphs, the section gives a one-line message. The clinician view does not show it.
- The interval inputs are kept in the saved file and the share link, and by Undo. Each change to them is an undo step. They are left out when blank, so a graph without them saves and links exactly as before. Older versions open these files and links and ignore the inputs.
- R code: with the Bonferroni test and an estimate and SE for every hypothesis, the graphicalMCP code works the bounds out from the test's rejections and final graph (`res$outputs$rejected`, `res$outputs$graph$hypotheses`). The gMCP code calls `simConfint()` where it gives these bounds (one null value for all hypotheses, not every hypothesis rejected), with a function of the standard errors. Otherwise it works them out with `getRejected()` and `getWeights()` and says why. With "Upscale weights" ticked, the gMCP code gives a note in place of the bounds, since `gMCP(upscale = TRUE)` can reject differently from the app's Bonferroni graph. Both end with the Sketchpad's own bounds as a comment. Other graphs export as before.
- SAP text: for the Bonferroni graph with one-sided p-values, the reporting paragraph's bracket also offers compatible simultaneous intervals, citing Strassburger and Bretz (2008) and Bretz et al. (2009, section 3.2), and says that they show only that the effect of a rejected hypothesis lies beyond its null value, unless every hypothesis is rejected.
- About: simultaneous intervals leave "Not covered", with a line on what the Test tab gives and Guilbaud (2009) for graphs that are not alpha-exhaustive. New references: Guilbaud (2009), Schmidt and Brannath (2015), Brannath, Kluge and Scharpenberg (2026). The Export tab's description of the saved file names the interval inputs. Help lists the new section.
- The t distribution (`ptUpper`, `qtUpper`) agrees with R's `pt()` and `qt()` to about 1e-11.
- Tests: self-tests of the t distribution against R, Schmidt and Brannath (2015, Table 2, both scenarios), Bretz et al. (2009, Fig. 4), a fixed sequence, the gMCP vignette and 300 random graphs; the saved file, link and undo copy; the R code. The 1.1.4 citation check now names the 2011 paper it guarded against. Browser checks 129 to 131, and the two 1.3.0 comparisons allow the new section. Self-tests: 194.

## 1.4.38 (2026-12-09)

How to cite the Sketchpad, and a graph drawn with it, in a paper or report (plan of 9 December 2026). No test result, weight or level the app shows has changed.

- The Sketchpad has a DOI on Zenodo: 10.5281/zenodo.25021294. It stands for every version and leads to the newest. Each GitHub release from 1.4.37 on is archived there with its own DOI.
- Export tab: a new **How to cite** button, in both views. It shows:
  - the citation of the Sketchpad and a BibTeX entry;
  - a sentence for a paper, with its references. It cites Bretz et al. (2009), and also Bretz et al. (2011) for a closed test, Xi et al. (2017) for the parametric test, Maurer and Bretz (2013) for an entangled graph and Spiers et al. (2026) for a graph from multigrain;
  - buttons for the files to keep with the paper: Save as a file, the graphicalMCP code (Plain language unticked) and the share link.
  Each part has its own Copy button.
- About: the citation has the DOI, and a line says where to find the BibTeX entry and the sentence.
- The citation year is the year of the version's release, so a version released in 2027 will be cited as 2027.
- The TikZ code and the beamer frame end with a comment line naming the Sketchpad and its version. The SVG picture holds the same line in a metadata element, and the PNG picture in a "Software" text chunk. Neither is drawn, and nothing from the graph goes into them.
- `CITATION.cff` has the DOI.
- Tests: self-tests of the citation, the BibTeX entry, the sentence and the PNG text chunk; an engine check of the line in every picture file, with the chunk's CRC checked against Node's zlib; browser checks 126 to 128. Self-tests: 184.

## 1.4.37 (2026-12-09)

Changes from four simulated clinician sessions on 7 December 2026: one fault, and clearer words in the clinician view (Plain language ticked). No test result, weight or level the app shows has changed.

- What would it take?: a highlight from "Show" stays with the test it was shown in. Up to 1.4.36 it came back in a new test (What if, Use p-values, Reset or an edited p-value) when that test reached the same step, with a share that no longer applied. Both views.
- What would it take?: each way in that a result blocks ends with a sentence of its own, such as "With these p-values H1 does not succeed." (with Plain language unticked, "… is not rejected."). Up to 1.4.36 it ran on as "… which is enough. but H1 does not succeed with these p-values". Both views.
- Once the test has finished, the clinician view says "H4 is not claimed: its p-value 0.03 is bigger than its share of 2.5%." and "Not claimed: … It could have been claimed if:". Up to 1.4.36 it still said "cannot be claimed yet" and "It could be claimed if". Under a circle with no share, the drawing says "no share yet" while the test runs and "no share" once it has finished, in place of "above its share".
- A line under the Result says "Not claimed means this plan cannot count it as a success with these results. It does not show that the treatment has no effect."
- Where a share goes once a question has been claimed (step-by-step test only):
  - The plain-language text says that the arrows are redrawn, and how a share that would come straight back is shared out (Bretz et al., 2009, Algorithm 1, p. 591).
  - A step whose split differs from the starting rules says why, for example "H1 had already been claimed, so the arrows had been redrawn."
  - In Test mode the bar under the drawing says "The arrows show the plan now, after H1 was claimed."
- With "one direction" set, a line says why the allowance is 2.5%: "For p-values in one direction, regulators prefer half the allowance usually used for both directions. Here, 2.5% in one direction matches 5% shared equally between both directions." (ICH E9, 1998, section 5.5). The figures follow the allowance set.
- What if: a question supposed to succeed shows "✓ Supposed (step 1)" under its circle and in the table, still in green, and a screen reader hears "supposed". Use p-values still says "Claimed".
- The Test tab's first line says which p-values to enter: "Enter one-direction p-values for each question, as set at the top, …", or "both-direction".
- The one-direction or both-directions drop-down has a plain spoken name for screen readers: "Are the p-values for one direction or both directions?".
- The count beside "What would it take?" reads "3 not claimed yet", or "3 not claimed" once the test has finished, in place of "3 open".
- Tests: browser checks 117 to 125, and a self-test of the step text for the test pack's Task 2. Self-tests: 180.

## 1.4.36 (2026-12-08)

The four small faults left from the stress test of 3 December, a lost click after a typed value, one more citation in the SAP text, and a visitor count for the live page. No decision, weight or level the app shows has changed.

- A value typed in a box and followed straight away by a click, with no Enter, no longer loses the click. This covers α, p-values and correlations in the Test tab, the title, notes, groups and p-values in the Graph tab, the Optimise tab's boxes, the Power tab's target power and correlations, and a kept graph's name in the Compare tab. Up to 1.4.35 the panel was redrawn while the mouse button was held, so the click did nothing and had to be made again. A finger tap was not affected.
- Very small p-values keep their value. Up to 1.4.35 a p-value below about 1e-18 lost digits, so the test log said "p = 0" for p = 1e-20. Decisions and exports did not change.
- Open a saved graph: a file whose list of arrows or diagonal entries is damaged (a number, a word or an object in place of a list) gets a readable message, such as "This file's list of arrows could not be read." Up to 1.4.35 the message was technical, such as "number -1 is not iterable".
- Compare tab: a damaged kept graph in the browser's storage, with no hypotheses, is left out. Up to 1.4.35 the Compare tab showed an error each time it opened.
- A long hypothesis note with no spaces is shortened quickly, at the same point as before. Up to 1.4.35 a note of 5,000 letters took about 1.5 seconds, 5,000 emoji about 8 seconds and 20,000 letters about 23 seconds; each now takes a few milliseconds.
- SAP text: the sentence on one-sided Simes tests under negative correlation also cites Block, Savits and Wang (2008, Example 1), with the full reference.
- Visitor count: the live page counts visits with GoatCounter, without cookies. It is sent only the address "/" and the page's fixed title, never the graph, and only the page load is counted. It runs only on niamhfitzgerald.github.io: a downloaded copy or one on localhost counts nothing. The script is fixed by its integrity hash, so a changed script would not run. The privacy line in the footer, About, the README, the quick start and the user guide says so.
- Tests: browser checks 113 to 116 (very small p-values, a damaged kept graph, a click straight after a typed value in the other tabs, the visitor count); browser check 112 also clicks as a person does; engine checks 80 and 81 (damaged lists, long notes). Self-tests: 179.

## 1.4.35 (2026-12-07)

Changes from a check of the literature on 4 December 2026: new templates, new self-tests, two more citations in the Simes help and a fuller reference list. No test result, weight or level the app shows has changed.

- Five new templates in "More templates":
  - three doses, a primary and two secondary endpoints (Xi and Brockmann, 2026, Fig. 1);
  - composite endpoint and death: noninferiority, then superiority (Huque, Alosh and Bhore, 2011, Fig. 3);
  - noninferiority at two margins, then superiority on six endpoints (Cavender et al., 2027, Fig. 2);
  - two doses, a primary and two key secondary endpoints (Maher et al., 2026, supplemental Fig. 1b);
  - with Plain language off only: the advanced chain procedure B2 (Dmitrienko and Paux, 2017, Fig. 2.12), with the shares g1 and g2, both 1/2 to start.
- New self-tests from Xi and Brockmann (2026), Tables 1 to 5; Bretz, Maurer and Maca (2014), Figs. 14.3, 14.5, 14.10, 14.11 and 14.13; and Huque, Alosh and Bhore (2011), Fig. 3. Each new template also has a self-test that checks every weight and edge against its figure. `R/validate-literature-1.4.35.R` checks the same numbers in graphicalMCP.
- The Simes warning for a negative correlation, the weighted Simes help and the Help dialog also cite Block, Savits and Wang (2008). The weighted Simes help adds an example from Gou and Tamhane (2018): with a positively quadrant dependent pair, the Simes test rejects with probability 0.07375 at α = 0.05.
- Citations: Mielke et al. (2021) and Gou (2022) have one year everywhere. Gou (2022) and Westfall, Bretz and Tobias (2013) have full references, and the papers by Ondra et al. (2016) and Wang et al. (2015) are named where the code and self-tests use them.
- About: eight new references, and a second list, "Also cited in the template notes and self-tests". It gives full references for 33 works that the app cited by author and year only.
- Tests: the browser checks expect 30 templates. Self-tests: 177.

## 1.4.34 (2026-12-04)

Faults that could leave a test result that does not match the values on screen: two that the 1.4.33 review found, and four found while fixing them. No test result, weight or level the app shows has changed, apart from these wrong results.

- While a test is running (Run test, the moving dots of a step, or a closed test being worked out), a change waits: a p-value (in the Test tab or the Graph tab), Fill in p-values, α, one-sided or two-sided, the test type, Upscale weights, a correlation and its Fill, Clear all and Copy buttons, a hypothesis's label and its group. The box keeps its old value, and the drawing says "Wait until the test has finished, then try again." Up to 1.4.33 the change restarted the test, but the step that was moving finished on the new test with the old values. So after α was changed to 0.001 the log could say "Rejected H1: p = 0.004 ≤ 1/2 × 0.001 = 0.0125".
- A closed test's result is kept only if the graph, the p-values, α and the test settings are the same as when the work started. Up to 1.4.33 a p-value typed while the weighted Simes test was worked out left the old adjusted p-values on screen as if they were for the new p-value.
- The toolbar's Design button is greyed out while a test is running, and the "your weights" entries of the Templates menu wait. Up to 1.4.33 both worked between the steps of Run test and while a closed test was worked out, and a closed test's result could then be filed under another test type.
- Simes within groups: changing a group after a test has finished clears the result and starts the test again, and the Power tab marks its run as out of date. Up to 1.4.33 the old result stayed as if it were for the new groups.
- Presentation mode: while a step's dots are moving, Reset is greyed out and the R key does nothing, and while Run test is running, Next does nothing. "Try another order" in the Test tab is greyed out while the dots move. Up to 1.4.33 Reset, R or "Try another order" replaced the test while the dots moved, and the step then finished on the new test, so the result was wrong: the example graph could end with H2 and H3 rejected, not H1, H2 and H3. Next pressed between the steps of Run test cut it short.
- A value typed in a box, followed straight away by a click on Run test, Step or a hypothesis with no Enter first, is used from the start of the test. Up to 1.4.33 the test started first and then restarted part-way: Run test stopped after one step, or a closed test's result was not shown.
- Tests: 3 new browser checks (110 to 112). Self-tests: 165.

## 1.4.33 (2026-12-03)

Three faults left after 1.4.32. No test result, weight or level the app shows has changed, apart from a damaged weight expression in a saved file or link, which now opens with the weight stored beside it.

- While a test is running (Run test, the moving dots of a step, or a closed test being worked out), a new graph does not load and Clear graph does nothing. The drawing says "Wait until the test has finished, then try again." until the test has finished. Up to 1.4.32 a template, Compare's Load, Open a saved graph, a Matrix tab import or Clear graph replaced the graph during the run, the page stayed in Test mode with the old test, and it stopped with an error.
- Arrange: a hypothesis added while the hypotheses are still moving stays where it was put, and a graph loaded then keeps its own positions. Up to 1.4.32 the first stopped with an error, and the second took the old graph's positions.
- Weights: names that JavaScript gives every object, such as `toString` and `valueOf`, are ordinary variable names, starting at 1/2 like any other. Up to 1.4.32 such a weight became a JavaScript function, and every redraw stopped with an error while the line under the drawing still said "Valid graph". `constructor` was refused and is now an ordinary name too. `__proto__` is still refused. A saved file or link with such a name as its test type opens with Bonferroni.
- Weight expressions from a saved file or link: an expression that cannot be read, such as one with `%`, `$`, a brace or a missing bracket, is dropped, and the weight stored beside it is used. Up to 1.4.32 the expression was kept as text, its weight became 0, and its characters went into the TikZ and beamer code as they were, so a crafted link could add TeX code of its own. The TikZ and beamer code now holds only the characters a weight expression can hold. Expressions typed in the page, and every saved graph whose expressions can be read, give the same code as before. An expression that divides by zero with its variables' values is kept, with weight 0, as before.
- Import from R: the default-graph box and "Entangled graph from gMCP code" refuse a weight expression that cannot be read, with their usual message. Up to 1.4.32 they built the graph and gave that weight 0.
- Tests: 2 new browser checks (108 and 109) and 2 new stress checks (78 and 79). Self-tests: 165.

## 1.4.32 (2026-12-03)

Two faults found by a stress test of 1.4.31. No test result, weight or level the app shows has changed.

- Hypothesis labels are shown as typed in the Test tab's "What would it take?" cards, in its plain-language Result line and in the Power tab's "Define success" summary. Up to 1.4.31 these three places wrote a label into the page as markup, not as text. So a label could hold page code, and a crafted share link could run its own code in the page: on opening, or once a hypothesis was ticked under "Define success". A label such as `Dose<High>` also lost its end there (it showed as "Dose").
- Labels read from a saved file, a share link or a multigrain exchange file are one line: each line break, with the spaces round it, becomes one space. Up to 1.4.31 a line break in such a label ended a comment line in the graphicalMCP code of a parametric test and in the Power tab's R code, so the rest of the label became R code. Labels typed in the page and names from the R imports were already one line.
- Tests: 1 new browser check (107) and 1 new stress check (77). Self-tests: 165.

## 1.4.31 (2026-12-03)

Two small points the 1.4.30 review left, and other ways of writing an assignment in R. No test result, weight or level the app shows has changed, apart from the gMCP case in the fourth point, which was read wrongly.

- Import from R: in plain weights without `c()`, a line break inside a name in quotes stays in the name and becomes a space, as with `c()`. Up to 1.4.30 it became a comma, so `"Overall` with `survival" = 0.5, B = 0.5` on the next line gave the name "Overall,survival". Named weights one per line, such as `H1 = 1/2` with `H2 = 1/2` on the next line, or with `;` between them, now read; up to 1.4.30 they gave "Could not read "H1" as a number". Plain numbers, and named weights such as `H1=1/2 H2=1/2`, read as before.
- Import from R: a right assignment to a name in quotes or backticks, or a chain such as `-> w -> v`, after the closing bracket reads again, as in 1.4.29. 1.4.30 stopped with "The text ... cannot be read". A right assignment to part of something, such as `-> names(w)`, `-> w[1:2]` or `-> x$w`, still stops with that message.
- Import from R: in the Weights, Names, Transition matrix and p-values boxes, `w <<- c(...)`, `w = c(...)`, `"w" <- c(...)` and `` `w` <- c(...) `` now read, as `w <- c(...)` did. The `=` form counts before `c()`, `matrix()`, `rbind()` or `cbind()`, so the lines graphicalMCP writes, such as `hypotheses = c(0.5, 0.5),`, paste in as they are. Up to 1.4.30 these gave "Could not read ... as a number", or extra names in the Names box. Named values such as `H1 = 1/2, H2 = 1/2` and labels such as `Primary=OS(ITT)` read as before.
- Entangled graph from gMCP code: a line with `<<-`, a name in quotes or backticks, or a right assignment such as `c(1/2, 1/2) -> w` now reads, and a later line can use the name. Up to 1.4.30 `<<-` and quoted names stopped with "Could not read", and after `c(0, 1) -> v` a later `weights = v` said "v" is used before it is defined. If `v` had been set before, 1.4.30 used the old `v` with no message; now the new values are used, as in R. A right assignment follows the same rules as `<-`, so `new(...) -> graph` followed by `graph <- substituteEps(graph, ...)` stops with a message, as `graph <- new(...)` already did.
- Tests: 1 new browser check (106) and 2 new stress checks (75 and 76). Self-tests: 165.

## 1.4.30 (2026-12-02)

Three older points the 1.4.29 review found. No test result, weight or level the app shows has changed.

- TikZ and beamer: a backslash in a hypothesis label, group name or beamer caption is written as `\textbackslash{}`. Up to 1.4.29 it was written as `\textbackslash\{\}`, which pdflatex prints as `\{}`. The characters `<`, `>` and `|` there now get `\textless{}`, `\textgreater{}` and `\textbar{}`, as the title already did; up to 1.4.29 pdflatex printed `p<0.05` in a label as `p¡0.05`, `A>B` as `A¿B`, and `|` as a dash. Text without these four characters is written as before.
- Import from R: code after a closing bracket, such as `w <- c(1, 0)/2`, now stops the import with a message that names it: "The text "/2" after c(...) cannot be read. Write the values out in full inside the brackets." Up to 1.4.29 this code was dropped with no message, so `w <- c(1, 0)/2` read as 1 and 0. This holds in the Weights, Names and Transition matrix boxes, in the Test tab's box for pasting p-values and in "Entangled graph from gMCP code". A comma at the end of a row, a `;`, a `#` comment, a right assignment such as `-> w` and new lines of code such as `names(w) <- c(...)` are read as before. Inside `matrix()`, `rbind()` or gMCP code, code on the next line before the closing bracket counts too, as R reads it there.
- Import from R: a line break inside a name in quotes becomes a space in named weights and in "Entangled graph from gMCP code" too, as in the Names box since 1.4.29. Up to 1.4.29 the line break reached the label.
- Tests: 1 new browser check (105) and 2 new stress checks (73 and 74); stress checks 70 and 71 and browser check 102 have new cases. Self-tests: 165.

## 1.4.29 (2026-12-01)

Four points 1.4.28 left. No test result, weight or level the app shows has changed.

- TikZ: a ✓ in a label, description or title is written as `\checkmark`, which needs the amssymb package. The first line of the TikZ code (one picture, side by side, or all the steps) now names `\usepackage{amssymb}` when the code holds one. Up to 1.4.28 pdflatex stopped there in an article, with no hint. The beamer frame is as before, since beamer loads amssymb.
- Import from R: in R code in the Weights, Transition matrix and Names boxes, a `#` outside quotes starts a comment, as in R. The Names box is now two lines high and keeps line breaks; a line break inside a name in quotes becomes a space. Up to 1.4.28, `c("H1", # primary` with `"H2")` on the next line gave a second name, `# primary "H2`, with no message, and a comment in the weights or the matrix gave "Could not read". A plain list without R code, such as `H#1, H#2`, reads as before. The p-values box is unchanged.
- Entangled graph from gMCP code: it reads the Sketchpad's own gMCP export and the Power tab's gMCP code. It now reads `rownames()` and `colnames()` lines and `matrix2graph()`, as gMCP does, and skips lines that only call a function it does not read, such as `generateWeights(graph)`. Up to 1.4.28 the export stopped at its first `rownames()` line. ε comes back as a number, such as 999/1000.
- Symbols in labels: 39 symbols from U+2600 to U+27BF that are drawn wider than the font size now count their width, from 1.01 for ⚢ to 1.40 for ➀ to ➈ (★ 1.05, ☎ 1.25, ☝ ✌ ✍ 1.27). Up to 1.4.28 each counted 1.0, so eight ➀ ran 18 px past their circle. Every other character keeps its width.
- Tests: 3 new browser checks (102 to 104), 4 new stress checks (69 to 72) and 1 new self-test. Self-tests: 165.

## 1.4.28 (2026-12-01)

Four points the 1.4.25 review left. No test result, weight or level the app shows has changed.

- Import from R: a name in quotes may hold brackets, commas, `#` and escaped quotes, as R allows. Up to 1.4.27, `c("Quality of life (EORTC", "OS")` gave "Unbalanced brackets", `c("QoL)", "OS")` read as one name, `c("a\"b", "c")` ran the two names together, and a `#` in a quoted name in gMCP code was taken as the start of a comment. An unclosed quote now says so. Names without quotes inside, brackets, `#` or backslashes read as before.
- Arrange: rows move apart where they would be less than 40 px apart, as neighbours in a row already do. Up to 1.4.27, two-line descriptions under circles at Compact came 37 px from the next row (Two rows, Grid, Order of testing and Column). Every other layout keeps its places.
- Emoji and symbols in labels: an emoji is given the room it is drawn in, however many parts it is made of, and symbols such as ★ ✓ ♥ ☀ a little more. Up to 1.4.27 eight emoji ran 57 px past their circle, and two joined family emoji got a circle 109 px wide for a 38 px label. A description cut with "…" no longer splits an emoji. Labels without emoji or such symbols keep their size.
- TikZ and beamer: when a label, description or title holds characters pdflatex cannot print, comment lines under the first line name them and say what to compile with. Up to 1.4.27 pdflatex stopped with no hint in the code. Code that needs no such note is as before.
- Tests: 2 new browser checks (100 and 101) and 4 new stress checks (65 to 68). Self-tests: 164.

## 1.4.27 (2026-11-30)

The Arrange menu fits inside the drawing. No result the app shows has changed.

- Arrange menu: on a phone, or in a short or narrow window, the menu stays inside the drawing and scrolls inside if it is taller. Up to 1.4.26 the drawing cut it off. On an iPhone 13 held upright, Circle, Line, Order of testing, Compact, Normal and "Reset arrow curves" could not be pressed. On the smallest phones nearly every button was out of reach.
- Where the menu has room, as on a desktop at 1400 x 900 or an iPad held upright, it opens as before. At 1024 x 768 (a desktop, or an iPad held sideways) it opens 15 px further right, so its left edge is no longer cut off.
- When the Arrange button sits low on a phone screen, the page first scrolls just far enough to show the menu. The Arrange button stays on the screen. A phone's address bar showing or hiding does not move the page.
- Tests: 1 new browser check (99). Stress checks: 64. Self-tests: 164.

## 1.4.26 (2026-11-27)

A fix to 1.4.25 for Greek and Cyrillic labels. No result the app shows has changed.

- Greek and Cyrillic labels get a little more room. On Linux, where these letters are drawn in the wider DejaVu Sans, a Cyrillic label in 1.4.25 could still touch the edge of its circle or box. GitHub's automatic checks run on Linux and caught this. On a Mac or Windows these labels now have more space to spare. Labels in Latin letters, Chinese, Japanese and Korean are as in 1.4.25.
- Tests: the stress check of the widths follows the new numbers. Stress checks: 64. Self-tests: 164.

## 1.4.25 (2026-11-27)

The five points the 1.4.24 review left. No result the app shows has changed.

- Labels in other scripts: Greek, Cyrillic, Chinese, Japanese and Korean labels fit inside their circle or box. Up to 1.4.24 every such letter counted as an average Latin letter, so a Cyrillic, Chinese or Japanese label could run past its shape. Labels in Latin letters are the same size as before, and arrow labels sit where they did.
- Descriptions in Chinese, Japanese and Korean wrap between characters onto their two lines. Up to 1.4.24 such a description, with no spaces, stayed on one long line.
- Arrange: hypotheses with long labels or descriptions get more space. Neighbours in a row, and every two on a circle, are at least 40 px apart. Up to 1.4.24 the gap did not depend on how wide the hypotheses were, so wide ones overlapped. Graphs whose hypotheses fit are arranged as before. The one exception is the Compact gap with descriptions shown, which now spreads a little: Circle in either shape, and with boxes also Line, Grid, Two rows and Layers. The space between rows is as before.
- Import from R, the gMCP entangled import, the default-graph text and files from multigrain without places: long names get the same room.
- Matrix tab: in Test mode, the dash for a rejected hypothesis is darker, at least 4.5 to 1 in every theme (up to 1.4.24 as low as 3.1 to 1).
- Default-graph picture: the "* lost" note is darker, 6.4 to 1 on white (up to 1.4.24, 2.6 to 1).
- Test tab: the Bonferroni line gives the page of Algorithm 1 in Bretz et al. (2009), p. 591.
- Tests: 4 new browser checks (95 to 98) and 2 new stress checks. Stress checks: 64. Self-tests: 164.

## 1.4.24 (2026-11-27)

Five small fixes left by earlier reviews. No test result has changed.

- Beamer frames: the last caption says "Final result" only once the test has finished. Part way through a step-through, or in What if, it ends "Still open: …" instead. Up to 1.4.23 a frame after one step could say a hypothesis was not rejected when a later step rejects it. With a closed test (Simes, Simes within groups or parametric), before Run test, the frame shows the initial graph and the line under the button says to run the test; up to 1.4.23 it followed the Bonferroni graph.
- TikZ: Greek letters in symbolic weights are written as LaTeX symbols, so η, or α typed as `alpha_`, no longer stops pdflatex. Greek Extended letters (for example ἀ) in labels and titles become their base letter, and ϱ and ϖ get their LaTeX names.
- Rejected hypotheses: their label, weight and description are a darker grey, at least 4.5 to 1 against their fill in every theme, in the pictures and in TikZ (up to 1.4.23 as low as 2.4 to 1). The dashed outline and the line through the label are as before. In TikZ a rejected hypothesis also has the pictures' light grey fill, so its text stays clear on a coloured band.
- Long labels: a circle or box widens to fit its label. Up to 1.4.23 a hypothesis was at most 220 px wide, and a label of more than about 25 characters ran past its edge.
- TikZ bands: with descriptions shown, a group's band is sized by LaTeX to hold the descriptions, which in TikZ are wider than on the drawing. Such a picture needs the `fit` library, and its comment line says so. In side-by-side and steps pictures the panels move a little further apart, so the bands do not meet. Pictures without such a band are as before.
- Tests: 5 new browser checks (90 to 94) and 1 new self-test. Stress checks: 62. Self-tests: 164.

## 1.4.23 (2026-11-27)

A one-page quick start, and a link to it from Help. No result the app shows has changed.

- Quick start: `docs/quick-start.md`, six steps from opening the page to a tested graph, with a short part on working with a clinical team and two screenshots. GitHub Pages shows it as a web page beside the user guide.
- Help: a first line, "New here?", links to the quick start on the web, in a new tab. The page makes no network request unless the link is pressed. In a downloaded copy used offline, the link needs the internet.
- README and user guide: a line near the top of each points to the quick start.
- Tests: 1 new browser check (89). It checks that every button name in bold in the quick start is still a label on the page, and the version line, the screenshots and the links. Stress checks: 62. Self-tests: 163.

## 1.4.22 (2026-11-26)

A clearer tab icon. Nothing the app does has changed.

- Tab icon: three hypotheses with arrows going round, in white on the same blue, in place of two linked circles. It reads as a small graph even at the smallest tab size. The icon written into the page, `favicon.png` and `apple-touch-icon.png` all show it.
- Top bar: the logo is the same drawing, with the hypotheses in the page's blue and the arrows in the text colour. Its size and place are as before.
- Link preview: `docs/preview.png` was taken again, so it shows the new logo and today's page. The version number is left out of it, so it needs taking again only when the page's look changes. LinkedIn keeps its own copy until the page is checked again in its Post Inspector.
- Browsers keep their own copy of a site's icon, so Safari and bookmarks may show the old icon for a while. An icon already added to an iPhone home screen keeps the old picture until the page is added again.
- Tests: 1 new browser check (88). Stress checks: 62. Self-tests: 163.

## 1.4.21 (2026-11-25)

Claimed hypotheses drawn as successes, descriptions on the drawing, and boxes as well as circles. No result the app shows has changed.

- Green claims: with Plain language ticked and the Bonferroni test, a claimed question is drawn in light green with a green outline, and a tick in a green circle at its top right. Its caption is green. The PNG pictures show the same. In the statistician view a tick in the Export tab, "Draw rejected hypotheses in green, with a tick, on the drawing and in the pictures", does the same for every rejection, with any test, on the drawing and in the PNG, SVG, TikZ and beamer exports. It is off at first and the browser remembers it. A closed test in the clinician view stays grey, as before.
- Descriptions on the drawing: a tick in the Graph tab, "Show descriptions on the drawing", in both views. Each description shows under its circle, or inside its box, on up to two lines, cut short with "…" when longer. The whole description is in the hover text and the screen-reader label. Arrows and weight labels are kept off it, and group bands, Fit and the picture edges make room for it. An arrow that leaves a circle downwards runs under its description, behind a white edge. In Test mode, the level and p-value captions move down below it. The tick is saved with the graph, in share links, kept copies and undo. Loading a template or Clear turns it off.
- Shapes: "Shape: Circles | Boxes" in the Graph tab, in both views, for the whole graph. Boxes are rounded rectangles, wider for long labels and for descriptions. Arrows end at the box edge, and the ring, the blue dot and the badges sit at its top right corner. Every picture and export follows the shape, with a `hypbox` style in TikZ. The shape is saved with the graph, in share links, kept copies and undo. Loading a template or Clear goes back to circles.
- Beamer: in a frame with descriptions shown, the arrows and weight labels are also kept off the level captions. LaTeX measures the frame and scales it down to fit the slide, 4:3 or wider, when it would not fit. Frames without descriptions are as before.
- In the statistician view, with circles, descriptions off and the green tick off, every picture and export is as in 1.4.20.
- User guide: the shape, the descriptions and green rejections.
- Tests: 3 new browser checks (87); the clinician-view check lists the new controls as planned differences. 2 new stress checks (62). Self-tests: 163.

## 1.4.20 (2026-11-25)

Three points left from the review of 1.4.19. No result the app shows has changed.

- Beamer frames: a rejected hypothesis shows the weight it was rejected at, as the drawing in Test mode and the other pictures do. Up to 1.4.19 it showed its starting weight, so in Bretz et al. (2009), Figure 4, H1 showed 1/3 beside "Rejected H1: p = 0.02 ≤ 0.025". It now shows 1/2.
- Steps side by side: the button and its tick now also show with a closed test (Weighted Simes, Simes within groups or parametric) in What if (Bonferroni graph). The picture draws the hypotheses you reject by hand, as the beamer frames already did. Outside What if they stay hidden, and the line under the buttons now points to What if, in place of a second message below.
- TikZ and beamer: a Greek letter other than α in a hypothesis label, a group name or a beamer caption stopped pdflatex. Every Greek letter is now written as LaTeX maths, as in the title.
- Help: the Export line says the steps picture also follows What if.
- User guide: the steps picture with a closed test, the beamer weights and Greek letters in TikZ.
- Tests: 2 new browser checks (84); browser check 82 reads the new line under the buttons. 1 new stress check (60). Self-tests: 163.

## 1.4.19 (2026-11-24)

All the steps of the test in one picture, and a shorter correlation help. No result the app shows has changed.

- Steps side by side: a new button in the Export tab, "Steps side by side (PNG)", in both views. It draws the graph at the start and after each rejection, with the hypotheses in the same places, as in Bretz et al. (2009), Figure 4. Under each picture is a caption with the p-value and the level it was compared with. With Plain language ticked, the caption is in plain words ("After H3 is claimed"). It follows the steps taken in Test mode, or else the automatic run on the p-values, or in What if the hypotheses rejected by hand. A tick draws the same in the SVG and TikZ exports. Files end in `-all-steps`. The button is there for the Bonferroni test only (a closed test has no steps; a line says so) and not for an entangled graph. When there are no steps to draw, a note says why.
- Correlation help: the paragraph on what correlation to enter (Power, Optimise and the parametric test) is now in a closed section, "What to enter", under the box. The text is unchanged.
- Help: the Export line names the new button and its tick.
- User guide: the steps picture and the What to enter section.
- Tests: 2 new browser checks (82). Self-tests: 163. Stress checks: 59.

## 1.4.18 (2026-11-24)

A title for the graph, and a name for the downloaded files. No result the app shows has changed.

- Title: a box at the top of the Graph tab, in both views. The title is drawn above the graph on the drawing and in the PNG, SVG and TikZ pictures, and it is the frame title of the beamer frames. A tick in the Export tab leaves it out of the pictures. Greek letters in the TikZ and beamer titles are written as LaTeX maths. It is kept in saved files, share links, kept copies and undo. Loading a template clears it. With no title, the drawing and every export are as in 1.4.17.
- File name: a box at the top of the Export tab names the downloads in that tab, the Download button and the More menu item. It is filled in from the title (letters, digits and hyphens, at most 60 characters), or reads `multiplicity-graph` when there is no title. A typed name is kept until the box is cleared or another graph is opened. Each download keeps its ending (`-components`, `-steps`, `-gMCP` and the file type). The Optimise tab's script keeps its own name.
- User guide: the title and the file name.
- Tests: 2 new browser checks (80). Self-tests: 163. Stress checks: 59.

## 1.4.17 (2026-11-23)

Four points from the review of 1.4.16. No result the app shows has changed.

- "At least k of m" note (k of 2 or more): the Rüger-based test rejects nothing unless at least k p-values are at most 2α/(m − k + 2) (Guilbaud, 2026, Fig. 1). So when fewer than k primaries have an effect, the template is usually more likely to reject at least one primary (Maurer and Bretz, 2013, p. 1751). With very high correlation and small or no effects, the Rüger-based test can reject at least one more often (Guilbaud, 2026).
- Help: the parametric test needs statistics that are centred at zero when the effects are zero (Xi et al., 2017, p. 920). It said "when the null hypotheses hold", but a one-sided null also allows an effect below zero.
- Correlation help (Power tab and parametric test): the formula for two populations that partly overlap also assumes the same ratio of treated to control patients in every part (Luschei and Brannath, 2026a, eq. 4).
- References: the notes on Luschei and Brannath (2026a) and Guilbaud (2026) name the parts now cited.
- Tests: the stress suite's random cases now come from the app's own mulberry32 generator. The old generator lost digits and fell into a loop of 10,466 numbers, so most random checks reused the same numbers. 1 new stress check (59); browser check 77 reads the new text (78). Self-tests: 163.

## 1.4.16 (2026-11-23)

The optional wording fixes from the literature review of 20 November. No result the app shows has changed.

- Plain language: the opening sentence gives the chance as "1 in 40" next to the percentage when 1/α is a whole number, as the FDA guidance does (for example "a 2.5% (1 in 40) chance").
- About: for two-sided statements, run the graph twice on one-sided p-values, once for benefit and once for harm, each at α/2 (Asikanius et al., 2026).
- Correlation help (Power tab and parametric test): the correlation for the same test in two populations that partly overlap. It cites a second 2026 paper by Luschei and Brannath, so the two are now 2026a (Statistics in Medicine) and 2026b (arXiv).
- Help: the parametric test needs statistics that are centred at zero when the null hypotheses hold.
- Simes help (Test tab): on an equal-weight Holm graph the closed Simes test is Hommel's procedure. Hochberg's procedure is not built in; it equals Hommel's for two hypotheses and never rejects more.
- Template notes: simple successive I names the procedures of Chen, Luo and Capizzi (2005), Ouyang et al. (2020) and Quan, Luo and Capizzi (2005) it matches or resembles. General successive names Chen's matched scheme (γ = δ = 1/3) and the enhanced mixture procedure of Kordzakhia et al. (2018), which needs a Simes test the app does not offer. "At least k of m" names the Rüger-based closed test, which is not a graph, for k of 2 or more.
- Adjusted p-values (Bonferroni): some gatekeeping papers print a "modified" adjusted p-value that is valid only at the stated α.
- A self-test label on Maurer and Bretz (2013) says its p-values are the repeated p-values at the second interim analysis.
- References: eleven new ones, among them Hommel (1988), Hochberg (1988) and Kordzakhia et al. (2018).
- User guide: the correlation note's list of cases.
- Tests: 3 new stress checks (58) and 2 new browser checks (78). Every check that reads the app's text fails on the 1.4.15 page. Self-tests: 163.

## 1.4.15 (2026-11-21)

Fixes and new wording from a literature review of 133 papers and 5 books. No result the app shows has changed.

- gMCP export: for the weighted Simes test with Upscale ticked, the code now calls `gMCP.extended()` with `simes.test`. `gMCP(test = "Simes")` ignores `upscale = TRUE`, so the old code could reject fewer hypotheses than the app (Chen, Luo and Capizzi, 2005, Table I). Every `gMCP.extended()` call now has a comment: read the adjusted p-values, since its rejected flags can miss a rejection when the graph is not alpha-exhaustive and Upscale is off.
- Two-sided p-values with the Bonferroni step-through: a warning line in the Test tab says the step-through cannot see the direction of an effect. It suggests entering 1 for a hypothesis whose estimate does not favour treatment, or using one-sided p-values. With Plain language on, the line is in everyday words. The opening sentence then speaks of finding an effect in either direction, and says a claimed question counts as a success only if its effect favours the treatment.
- Simes test: the Test tab and Help now say it is guaranteed to control the error rate with positively dependent statistics, and About says it controls the error rate with them. Before, all three said it needs them. About adds the two-sided case. With two-sided p-values, the negative-correlation warning no longer shows for two hypotheses, or for Simes within groups of two. For three or more hypotheses a softer line shows. The note on Brannath et al. (2009) is rewritten.
- SAP text: the hypotheses placeholder asks for the estimand. P-values outside the family are labelled nominal. The group sequential bracket covers the information fraction, recomputed boundaries, sequential or repeated p-values and estimates after early stopping. Unadjusted and adjusted p-values are reported side by side. The choice of the graph speaks of local powers. No reference was added.
- Help and About: the FDA guidance on weights that sum to 1, and a source for the advice on two-sided p-values. About lists more that is not covered, and says where graphicalMCP and gMCP cover it.
- Notes: the note on Glimm et al. (2010) is clearer. The correlation help adds a caveat on subgroup effects that differ in sign. The Power tab's note has four new sentences. The parallel gatekeeping template's note covers Upscale.
- References: nine new ones, among them Chen, Luo and Capizzi (2005) and Lawrence (2019).
- User guide: the sentences on Upscale, the warning lines and the Simes warning. README: the "Not covered" line.
- Tests: 32 new self-tests from published examples (163 in all), 7 new stress checks (55) and 2 new browser checks (76). The SAP self-test also reads the new SAP sentences. Every check that reads the app's text fails on the 1.4.14 page.

## 1.4.14 (2026-11-20)

The tab icon in Safari.

- Safari on the Mac showed a grey letter in place of the 1.4.13 tab icon, and Safari on the iPhone a globe. Safari does not use an icon written into the page. The same icon now also comes as two picture files beside the page: `favicon.png` (64 px) and `apple-touch-icon.png` (180 px, for iPhone and iPad Home Screens). The icon written into the page stays, so a downloaded copy of `index.html` still has one in Chrome and Firefox.
- Fetching the icon file is now the page's only network request. It goes to the site the page came from and carries nothing you enter. The README says so.
- Tests: the tab icon check also tests the two links and the two files. It fails on the 1.4.13 page. Browser suite: 74. Self-tests: 131. Engine stress suite: 48.

## 1.4.13 (2026-11-20)

Four accessibility fixes, from a check of every tab with an accessibility checker in light and dark mode.

- Footer: the version number and the Self-test button are now the same grey as the rest of the footer. They were faded, with a contrast of 2.3 to 1 on the cream page, below the 4.5 to 1 that the WCAG guidelines ask for. They are now 5.7 to 1 on cream and 7.8 to 1 in dark mode. Hovering with a mouse underlines them.
- Tab icon: browser tabs and bookmarks show a small icon, the logo from the top bar in white on a blue square. It is written into the page, so the page still makes no outside requests, and browsers no longer ask the site for a favicon.ico file that does not exist.
- Screen readers: the empty top-left cell of the six matrix tables now holds words that only a screen reader reads out. They are "Weights" and "From (rows), to (columns)" in the Matrix tab, "Component weights" for an entangled graph, and "Correlation" in the Test, Power and Optimise tabs. Up to 1.4.12 a screen reader announced a column with no name. Nothing changes on screen.
- Keyboard: the first press of Tab shows a "Skip to the drawing" button. Enter then moves straight to the first hypothesis, or to the start panel on an empty drawing, which saves nine presses of Tab. A mouse or a finger never shows it, and the share address in the address bar stays as it was.
- User guide: the keyboard table has a row for the skip button.
- Tests: four new browser checks (the footer's contrast in the cream, white and dark themes; the tab icon; the table corners; the skip button, also at phone width). Each fails on the 1.4.12 page. Browser suite: 74. Self-tests: 131. Engine stress suite: 48.

## 1.4.12 (2026-11-18)

A Download button for the picture of the graph, after a visitor asked for a PNG export and did not find the one in the Export tab.

- Download button: **Download** sits between Fit and Present. One press saves `multiplicity-graph.png`, the same file as the Export tab's Picture (PNG), with no preview first. On a phone held upright (640 px wide and narrower) the drawing's toolbar has no room, so the button sits in the top bar next to More. It shows with Plain language ticked or unticked, in Design and Test mode, and for an entangled graph (the view on the canvas). It is hidden in presentation mode. With an empty drawing it says "Add some hypotheses first."
- More menu: a new item, "Download a picture (PNG)", does the same.
- On a phone or tablet, after a download a message on the drawing says "Look for multiplicity-graph.png in Downloads (on an iPhone or iPad, in the Files app)." If the download fails, the message says how to save the picture from the Export tab instead.
- The hint box: with the wider toolbar it keeps more room clear on its right, so it never runs under the toolbar. On a drawing narrower than 660 px (for example an iPad held sideways, or a window about 900 to 1,080 px wide) it now sits under the toolbar, across the drawing, as on a phone, and the graph is fitted below it. Up to 1.4.11 that was on a phone only.
- The smallest phones: below 360 px wide the drawing's toolbar has slightly smaller gaps and padding. At 320 px (an iPhone SE, first generation) it was 4 px wider than the drawing, so the edge of Arrange was cut off; it now fits. 360 px and wider are unchanged.
- Help dialog: the Export line names the Download button and the menu item.
- User guide: the Export section names the Download button, and the Picture line gives the SVG button its real name, Vector picture (SVG) under "For documents and slides". It said "under More formats", a heading the page never had. The phone section and the Fit and More menu lines are updated too.
- Tests: three new browser checks (the Download button and menu item, which download byte for byte the Export tab's picture; the hint on narrow drawings; the toolbar on the smallest phones). Each fails on the 1.4.11 page. The clinician-view check lists the new menu item as a planned difference. Browser suite: 70. Self-tests: 131. Engine stress suite: 48.

## 1.4.11 (2026-11-13)

Finger gestures on phones and tablets. A pinch zooms the drawing, two fingers move it, and on a phone one finger on the drawing scrolls the page.

- Pinch and two fingers: on any touch screen, a pinch on the drawing zooms it about the point between the fingers, within the limits of + and − (0.25 to 3). Two fingers move the graph. After a pinch, the finger left down keeps moving the graph until it is lifted. A third finger is ignored, and so is a second finger while a hypothesis, its blue dot or an arrow's label is being dragged. Two fingers never add a hypothesis. This works in presentation mode too, which up to 1.4.10 had no way to zoom on a phone. Up to 1.4.10 a pinch did nothing on an iPhone, and in Chromium it threw the graph sideways.
- One finger scrolls the page: on a touch screen in the narrow layout (a phone, or a tablet held upright), outside presentation mode, one finger on empty drawing or on an arrow's line scrolls the page. Up to 1.4.10 it moved the graph, so a page scroll that started on the drawing moved the graph instead. A finger on a hypothesis, the blue dot or an arrow's label still drags it. A tap still selects and deselects, and a double-tap still adds a hypothesis. A scroll from the drawing keeps the selection. On a tablet held sideways, in presentation mode and with a mouse, one finger still moves the graph.
- At the very top of the page, one finger that drags down on the drawing does nothing, so Safari does not reload the page.
- Help dialog on a touch screen: the zoom line reads "Pinch or tap + or − to zoom, drag with two fingers to pan, Fit re-centres." With a mouse the line is unchanged.
- User guide: the phone and tablet section says how to zoom, move the graph and scroll the page.
- Checked on an iPhone in Safari, on preview copies of the page, before release.
- Tests: four new browser checks (two fingers and a pinch; one finger scrolls the page; two fingers when the browser drops pointer events; a drag down at the top of the page). Each fails on the page before its change. The Help zoom line check reads the new line. Browser suite: 67. Self-tests: 131. Engine stress suite: 48.

## 1.4.10 (2026-11-11)

The Power tab's R code now matches the test the tab simulates, and a footer button has a clearer name.

- Power tab, "Check it in R with graphicalMCP": the code now passes the test chosen in the Test tab to `graph_calculate_power()`. It uses the same test groups, test types and correlation matrices as the Test tab's graphicalMCP export, and the Power tab's correlations for the simulation. It also passes the success rule from "Define success" as `sim_success`. Up to 1.4.9 the code always used graphicalMCP's default, the Bonferroni test, and left out the success rule. So with weighted Simes, Simes within groups or the parametric test chosen, R gave lower power than the tab showed. The numbers in the tab were right. For Simes within groups the code carries the Test tab export's note (graphicalMCP uses Bretz et al. 2011, eq. 8), and with the upscale option the Test tab export's comment. The code for a Bonferroni test with no success rule is unchanged.
- Entangled graphs (gMCP `calcPower()`): the success rule is passed as `f`. When a closed test is chosen, a comment says the tab's numbers can be higher than the Bonferroni numbers from `calcPower()`.
- Footer: the button labelled "debug" now reads "Self-test". It runs the same self-test as before, as does the More menu.
- Checked in R with graphicalMCP 0.3.0 and gMCP 0.8-17. The written code was run for Bonferroni, weighted Simes, Simes within groups, the parametric test, both success rules, upscale and an entangled graph, and compared with the tab's own result at 100,000 trials. Every figure agreed within 3 standard errors, apart from Simes within groups. There graphicalMCP rejects more often, as the note says.
- Tests: one new browser check, which fails on the 1.4.9 page. The self-test browser check also reads the footer button. Browser suite: 63. Self-tests: 131. Engine stress suite: 48.

## 1.4.9 (2026-11-10)

A link preview for sharing the page, and a tidy of code comments. The tool behaves exactly as in 1.4.8.

- Link preview: the page now has a description and Open Graph tags. When the link is shared on LinkedIn and similar sites, the post shows the title, the line "Draw, test and optimise graphical multiple testing procedures in your browser." and a picture of the page. Up to 1.4.8 it showed the title only. The picture is `docs/preview.png` (1200 × 627 px), the page with its example graph. Only those sites fetch the picture; the page itself still makes no outside requests.
- Code comments: eight comments in `src/core.js` and `src/ui.js` pointed to sections of a plan that is not in the repository. Those pointers are gone. No code changed.
- Tests: one new browser check (the tags and the size of the picture). It fails on the 1.4.8 page. Browser suite: 62. Self-tests: 131. Engine stress suite: 48.

## 1.4.8 (2026-11-05)

One layout fault from the release checks (check 20, real Safari).

- Side panel with scroll bars that take space. On a Mac with a mouse plugged in, with "Show scroll bars" set to Always, and usually on Windows, a tab's scroll bar took about 15 px from the side panel. After stepping through the Fig. 2 template with p = 0.01, 0.5, 0.01, 0.01 and 0.001, the Status column in the Test tab was clipped by 8 px, and the tab scrolled 8 px sideways (4 px with Plain language on). The side panel now grows by the width of the scroll bar, so every tab keeps the same room inside. With overlay scroll bars (a trackpad, a phone or a tablet) nothing changes.
- Tests: one new browser check. It starts a second Chromium with its scroll bars shown, and it fails on the page before the change. Browser suite: 61. Self-tests: 131. Engine stress suite: 48.

## 1.4.7 (2026-11-04)

Five small points left open after the 1.4.3 release checks and the touch and phone work.

- Export, SAP / protocol text: the note under Copy tables names Pages. Copied tables paste into Pages as tab-separated text, as into Excel or a text editor. Word still gets real tables. Up to 1.4.6 the note named Word, Excel and a text editor only.
- Help dialog on a touch screen: the zoom line reads "Tap + or − to zoom, drag empty space to pan, Fit re-centres." A phone has no scroll wheel, and pinching does not zoom the drawing. With a mouse the line is unchanged.
- Clinician view: Run test moves the shares at the pace of Step and presentation mode, about 1.5 seconds a step, so they can be read. Up to 1.4.6 it took about 0.9 seconds a step. With Plain language off the pace is unchanged.
- Touch screens: the blue dot of the selected hypothesis has an invisible target at least 24 px across at any zoom. The dot looks the same, and a tap on a circle still selects that circle. Up to 1.4.6 the dot was about 6 px across on an iPhone held upright, and in Safari's engine a tap 6 px from it missed. With a mouse nothing changes.
- User guide: the clinician view hides adjusted p-values in the Test tab, and the Compare tab still shows them. Up to 1.4.6 the guide named no tab. It also says that Run test moves at the pace of Step in the clinician view, and that on a phone a tap close to the blue dot is enough.
- Tests: four new browser checks (the Copy tables note, the Help zoom line, the Run test pace and the blue dot target). Each fails on the page before its change. Browser suite: 60. Self-tests: 131. Engine stress suite: 48.

## 1.4.6 (2026-11-04)

Two R cross-checks parked since 1.2.0, now run, and one export that uses them.

- Export, graphicalMCP code for an entangled graph: for up to 8 hypotheses the code now builds graphicalMCP's own intersection weights with `graph_generate_weights()`, one table per graph, combines them with the graph weights c and prints the largest difference from the Sketchpad's table (0, up to rounding). Up to 1.4.5 it only named the function.
- `R/validate-entangled-1.2.0.R`: every case now compares the Sketchpad's intersection weights with gMCP's `generateWeights()` (case 1 only before) and with graphicalMCP's `graph_generate_weights()`. The graphicalMCP part runs without Java.
- Checked in R with gMCP 0.8-17 and graphicalMCP 0.3.0.9000: all seven cases of the script give the self-tests' rejections, and both packages' weights agree with the Sketchpad's. graphicalMCP also agrees with the new export for every entangled template, truncated Holm for 2 to 8 hypotheses, at least k of m and 40 random entangled graphs (largest difference 6e-13).
- Tests: two new engine checks, the export's new lines and (with R and graphicalMCP installed) a run of the exports in R. Both fail on the 1.4.5 engine. Engine stress suite: 48. Self-tests: 131. Browser suite: 56.

## 1.4.5 (2026-11-04)

One fix, found on a real iPhone in the 1.4.4 checks.

- Presentation mode: turning a phone or tablet between upright and sideways refits the graph, even after it has been moved. Up to 1.4.4 a drag on the drawing (easy to make by mistake while scrolling the page) stopped every later refit, and presentation mode has no Fit button. So a graph moved while the phone was sideways stayed at its sideways size once the phone was turned upright. A resize that does not turn the screen keeps a moved view, and design mode is unchanged.
- User guide: the phone section says how to scroll the page past the drawing, and that turning the phone refits the graph in presentation mode.
- Tests: one new browser check, which fails on the 1.4.4 page. Browser suite: 56. Self-tests: 131. Engine stress suite: 46.

## 1.4.4 (2026-11-04)

Phones and tablets. Eight fixes from the touch and phone plan of 4 November 2026 and the 1.4.3 release checks. With a mouse on a desktop the page behaves and reads as in 1.4.3, apart from fixes 4 and 5, which also mend desktop faults.

- Presentation mode on a phone: below 640 px wide the caption has its own row above Back, Next, Reset and Exit. Up to 1.4.3 it shared one row with them, got about 20 px of width on an iPhone, and the bar grew taller than the drawing and hid every hypothesis. When the side panel sits below the drawing (below 900 px), presentation mode now uses the full screen height and fits the graph above the bar, upright or sideways. The desktop view is unchanged.
- Finger taps: with a finger or a pen, a tap may wander 10 px before it counts as a drag (4 px before), and the two taps of a double-tap may land 30 px apart (9 px before). Up to 1.4.3 a small wobble moved a hypothesis in Test mode instead of claiming it, and nudged the drawing on empty space. A mouse keeps 4 px and 9 px.
- More menu on a phone: the menu stays on the screen and scrolls inside itself. Up to 1.4.3 it ran off the left edge, so its Plain language box could not be tapped, and off the bottom, where About and Clear graph sat at or below the edge of an iPhone screen. On a desktop the menu is as before.
- Refit: the drawing refits whenever the side panel moves below it or back (a window narrowed past 900 px, or a tablet turned), even after a zoom. Up to 1.4.3 a zoom stopped every later refit, so after narrowing the window the hint box could cover the graph (release check 29). Within one layout a zoom is still kept.
- Compare tab: the "Compare A with (B)" box is as wide as the side panel. Up to 1.4.3 it was as wide as its longest entry, a template name of 111 characters, and the tab scrolled sideways on a desktop, a tablet and a phone.
- Downloads: a downloaded file stays available for a minute (5 seconds before), since Safari on an iPhone or iPad asks first and reads the file only after the tap. On a touch screen, a note under the button says where the file goes and what to do if nothing was saved. If a download fails, a note says so on any device. A desktop download shows no note.
- Touch screens: the hint, "How to edit", the What-if line, the Help dialog, the presentation caption, the start panel on an empty canvas and the PNG note say "tap", "double-tap" and "touch and hold" instead of "click", "double-click" and "right-click". Hypothesis labels are never changed. Hover styles apply only where the device can hover, so a tapped button or hypothesis no longer keeps its hover look. With a mouse both are as before.
- Safe area: the page no longer asks to run under an iPhone's notch and home bar, so Safari keeps it clear of them.
- Tests: eight new browser checks, one per fix, each failing on the page without its fix. One existing check changed on purpose: the phone-width check of 1.1.5 now keeps a zoom on a resize within the narrow layout (390 to 600 px), since a resize from 390 to 1400 px now refits. Browser suite: 55. Self-tests: 131. Engine stress suite: 46.

## 1.4.3 (2026-11-03)

Two changes. An edit of the in-app notes that 1.4.2 did not cover, with a fuller Export entry in the Help dialog. Two sentences on the Compare tab in the clinician view, with a browser check that keeps them right. The edit of the notes keeps their meaning, references and numbers.

- Template notes (every template, the entangled graphs and the "for any m" templates): long sentences split, and semicolon joins and colons that set up a point made into full stops. Sentences over 40 words went from 16 to 2, and semicolon joins outside brackets from 28 to 1. The Fig. 2 note of Maurer and Bretz (2013) no longer ends on "the entangled graph remembers". It now says that the entangled graph remembers where that level came from.
- About: the opening and Validation paragraphs, and 8 of the 60 reference notes, have clause joins split. Semicolons that separate items in a list are kept, and so is "instead" in the Bretz et al. (2011) note, since it says that the app differs from graphicalMCP there.
- Tabs: the notes in the Graph, Matrix, Optimise, Compare and Export tabs, and the weights box of the "for any m" templates, have semicolon joins and set-up colons split. In the Graph tab's entangled graph section, "which one graph cannot" (a contrast at the end) now opens the sentence: "Unlike a single graph, it can remember where a level came from." The Matrix tab's import help says "Undo", as the Graph tab does. The Power tab notes needed no change.
- Help dialog: the Export entry now names every export in the Export tab. It adds the SVG picture, the beamer frames, the SAP or protocol text and "Open a saved graph", and, for an entangled graph, "Graphs side by side" and its tick box.
- Compare tab, clinician view: the clinician view (Plain language ticked) hides the Power tab, but the Compare tab named it twice. With the box ticked, the opening line now ends "Tests use the settings from the Test tab for both graphs." The note in "Power on the same trials" keeps its text and adds "Untick Plain language to see them." after the list of settings. Simulate both still uses the Power tab's settings, as before. With Plain language off, these two sentences read as in 1.4.2. The rest of the opening line is the edit above, the same in both views.
- Left as they were: section headings, button and tab names, the SAP text, the plain-language sentences, errors, warnings and status lines, the text the plain-off snapshot holds, and every phrase a self-test or browser check reads. In the Compare tab, the line "A is …; B is …" keeps its semicolon, since a browser check reads it. Neither snapshot holds the Compare text, so the checks needed no planned difference. A script compared every number, reference, code name and bold term in `src/core.js` and `src/ui.js` before and after the edit of the notes: all unchanged. No existing check was changed.
- Tests: one new browser check, for the Compare tab. In both views it reads the whole opening line and the power note. In the clinician view it also checks that no line names the Power tab without the pointer, and it unticks and ticks the box on the Compare tab. Browser suite: 47. Self-tests: 131. Engine stress suite: 46.

## 1.4.2 (2026-11-02)

An edit of the help text for clarity. The meaning, references and numbers are unchanged.

- Help dialog: "Teaching tools", a name used nowhere else in the app, now reads "What if (no p-values)", the button that lets you reject any hypothesis by hand. The Optimise entry is two sentences. In "What the guarantee rests on", two semicolon joins are now separate sentences, and ε is "evaluated numerically as 1/1000", the wording of the Variables section.
- Test tab, Test type section: the Bonferroni, Weighted Simes, Simes within groups, parametric and upscale notes have shorter sentences. Two sentences without a subject now have one, and the upscale note no longer ends on a contrast.
- Correlation help ("What to enter") and the file-format help in the Export tab: semicolon joins split, and commas after opening phrases.
- About, "Please check before relying on a result": seven semicolon joins and two colons that set up a point are now full stops.
- Left as they were: section headings, button and tab names, the SAP text, the plain-language sentences, errors and warnings, and the text the plain-off snapshot holds. A script compared every number, reference, code name and bold term in `src/ui.js` before and after: all unchanged. No check was changed.
- Tests: self-tests 131, browser suite 46, engine stress suite 46 (no new checks).

## 1.4.1 (2026-11-02)

One wording fix in the transition panel, and a browser check that keeps it fixed.

- With Plain language off, the hint under a transition's weight said "A letter such as ε or γ makes it a variable (advanced)." The word "advanced" pointed to the Advanced features switch, which went in 1.3.2. The hint now reads "A letter such as ε or γ makes it a variable." With Plain language on the hint is not shown, as before. Nothing else changes.
- Neither snapshot holds this hint: `tests/plain-off-1.3.0.json` has no Graph tab text and `tests/views-1.3.0.json` holds ids only. So the checks needed no planned difference. A search of `src/` and of the page text in both views found no other on-screen text naming the old switch.
- A comment in `src/head.html` now says the `.plain` box is in the Test and Graph tabs. No change on the page.
- Tests: one new browser check. It opens the first transition of two doses, two endpoints in both views, as drawn and with ε typed into its weight. It fails if the panel says "advanced" or if the hints change. Run against the 1.4.0 page, it fails on the old hint. Browser suite: 46. Self-tests: 131. Engine stress suite: 46.

## 1.4.0 (2026-10-29)

More exact parametric tests, and singular correlation matrices (F16 and F17 of the methods check of 27 October 2026).

- Parametric test, blocks of two to four correlated hypotheses: the probabilities are now computed by exact numerical integration, with no Monte Carlo error. Two statistics use the bivariate normal routine of Genz (2004, Statistics and Computing 14:251). Three or four use recursive conditioning on the first statistic (Genz and Bretz, 2009, section 2.1.2) with Gauss-Legendre panels, down to the bivariate routine. The panels are cut where the integrand bends sharply, as it does for nearly singular blocks. Checked against mvtnorm (TVPACK, and Miwa with 4096 steps) on 400 bivariate cases (largest error 4e-8) and 180 random blocks of three and four (largest error below 1e-8). Checked against exact integrals on 132 nearly singular blocks of three and 66 rank-deficient blocks of four rounded to six decimals, in several orders (largest error 2e-8).
- Test tab: adjusted p-values for blocks of two to four are exact; no standard error is shown for them. Blocks of five or more use the lattice rule as before (512 points, 12 shifts), with the standard error. The published examples match mvtnorm to 1e-8: Ristl et al. (2024), Koenig et al. (2025, Table 6), Zhang et al. (1997, Table 6) and the singular example of Thomas et al. (2020).
- Parametric constants (Power tab, Compare tab, expected gain): exact for blocks of two to four (within 0.001% of mvtnorm; up to 1.3.7 they were up to 0.5% out for two statistics and 2.6% for three). Blocks of five or more use 1024 lattice points and 8 shifts, the same shifts at every root-finding step, with the largest weight first (Genz and Bretz, 2009, section 4.1.3): worst error 0.84% on the test cases, against 3.8% in 1.3.7. The root is found by regula falsi on log c. Time per constant: under 20 ms for two or three statistics, 0.3 to 1 second for four (about 0.2 seconds before), about 0.6 seconds for five or six (about 2.5 times before).
- Singular correlation matrices are accepted: a full population, a subgroup and its complement (Thomas, Bornkamp, Posch and König, 2020, p. 58), where one statistic is an exact combination of the others. Test tab and Power tab show a grey note naming the hypotheses. A matrix is accepted when its smallest eigenvalue is at least -0.00001, so correlations rounded to six decimals pass in any order; it is then moved to the nearest valid matrix. A pair must still lie strictly between -1 and 1. The lattice rule handles a zero pivot as in Genz and Bretz (2009, section 4.1.4). The message for a matrix that cannot hold now says "not positive semi-definite" and suggests six decimals for the singular case.
- `R/validate-parametric-1.4.0.R`: the Test tab values above against graphicalMCP (to 3e-5, since its integration is random) and an exact closed test with mvtnorm (to 1e-7). Run with graphicalMCP 0.3.0.9000 and mvtnorm 1.2.4: all 14 checks pass. graphicalMCP accepts the exact singular matrix (`sqrt(1/2)`) and gives 0.04718, as the app does, but refuses the same matrix rounded to six decimals. For two nearly singular blocks graphicalMCP's default integration is about 1e-4 out; the script prints its value beside the exact one.
- An independent review of the new code against Genz (2004) and Genz and Bretz (2009) found that nearly singular blocks (such as correlations rounded to six decimals) were integrated less accurately, up to 1e-4, and that the answer could depend on the order of the hypotheses. Fixed before release; the self-test below covers both cases.
- Tests: four new self-tests (bivariate normal against mvtnorm, conditioning, parametric constants, the singular example in all six orders and to six decimals, and two nearly singular blocks in every order). Self-tests: 131. One new browser check for the singular case in the Test and Power tabs; the parametric browser check now wants no standard error for a block of four. Browser suite: 45. The engine stress suite's correlation check follows the new rule (pairs strict, three or more positive semi-definite). Engine stress suite: 46.

## 1.3.7 (2026-10-29)

One fix and one R cross-check from the methods check of 27 October 2026 (F5, and the graphicalMCP scripts that had not been run).

- Fixed: the default-graph import box (Matrix tab) split hypothesis names on commas as well as arrows, so the "Copy as text" output of a graph with names such as "H1,NI" (Hung and Wang, 2010) could not be pasted back: the box said a hypothesis appeared twice. On a line with arrows (`>`, `→`, `->`), only the arrows now separate the hypotheses. A line with no arrows still splits on commas, so `H1, H2, H3 : 1/2` reads as before.
- New self-test: the Hung and Wang template's default graph, copied as text and read back, has the same four names and the same intersection weights; a comma-only line still splits. Self-tests: 127. The browser check of the default-graph view also pastes the Hung and Wang text into the import box. Browser suite: 44. Engine stress suite: 46.
- `R/validate-methods-check-2026-10-27.R`: the graphicalMCP cross-check of the worked examples behind the 1.3.4 self-tests (Wang and Ting, 2014; Gou, 2024; Robertson, Wason and Bretz, 2020; Wang et al., 2015, Table 1 and Example 1; Zhang, Quan, Ng and Stepanavage, 1997, Table 6; Gordi and Khamis, 2004, Table II). Run with graphicalMCP 0.3.0.9000: all 35 checks pass, including all 20 results of Wang et al. (2015), Table 1, and the parametric adjusted p-values within Monte Carlo error. Row 5 under serial gatekeeping is printed as H1 only in that paper; graphicalMCP agrees with the app that all four are rejected.

## 1.3.6 (2026-10-28)

Entangled graphs: the component graphs drawn side by side, as in Maurer and Bretz (2013), Fig. 2 (p. 1746). Left for later since 1.2.0.

- Export tab, for an entangled graph: **Graphs side by side (PNG)** next to Picture (PNG). One panel per component graph, drawn as an ordinary graph in that graph's line style (the key of the All view), with the hypotheses in the same places in every panel and "Graph 1 (c = 1/2)" underneath. Two or three panels in a row, four as a 2 × 2 grid, more in rows of three. In Test mode the panels follow the current step: each graph's own updated weights and transitions, rejected hypotheses greyed in every panel (Fig. 3 drawn apart). The button shows in the clinician view.
- With Plain language off, a tick box under the SVG, TikZ and beamer buttons draws those three side by side too. The TikZ is one picture with a scope and name prefix per panel. The beamer frames show the panel set at every step, with each graph's own level (c × w × α, Algorithm 1, p. 1743) under its hypotheses, scaled to fit the frame when the picture is too wide or too tall. Download names end in `-components`.
- The SVG, TikZ and beamer exports of 1.3.5 are unchanged byte for byte (`exportSVG` and `exportTikZ` were split into a bounds, a body and a wrapper function so the panels could reuse them; checked on every template, ordinary and entangled).
- Tests: three self-tests (123 to 126): the Fig. 2 panels in SVG and TikZ, the layout rule with the Fig. 5 symbols, and the Test state of Fig. 3(c) with the beamer levels. Two browser checks (42 to 44). The views check lists the new button, its note and the tick box as planned differences from the 1.3.0 snapshot. Engine stress suite: 46. The TikZ and beamer files of Fig. 2 and Fig. 5 compiled with pdflatex (Metropolis theme) without errors.

## 1.3.5 (2026-10-28)

The last places a clinician met statistical words with Plain language ticked, and the toolbar decision left open since 1.3.1. With Plain language off nothing changes, except the end of presentation mode.

- Status line under the drawing: "The drawing is complete." with a sentence on the allowance, in place of "Valid graph… alpha-exhaustive". Errors and warnings keep their words.
- The moving dots carry the share handed on as a percentage ("+0.625%" instead of "+1/4"), the same number as the step sentence.
- Presentation mode (both views): after the last success the caption shows that step's own sentence; one more Next (or right arrow) shows "Finished" or "Stopped", and Back from there returns to the sentence. Up to 1.3.4 the final sentence never showed.
- "What would it take?" in What-if mode now ignores the typed p-values in the clinician view (decision D5): each card gives the share now and the most the question could ever hold.
- The Graph tab in the clinician view (decision D6): the table reads Question, Share at the start (as a percentage) and Hands on (in words), with no weight column; the panel of a question says "Share at the start", "When H1 succeeds, its share goes to", "Fraction" and "Handed on in total"; the panel of an arrow says "Arrow H1 → H2" and "Fraction handed on"; "How to edit", the design hint on the drawing, the screen-reader labels and the "+ Question" button follow. The inputs still take fractions. The template note, the Variables and Entangled graph sections and the fractions on the drawing are unchanged.
- Toolbar: "Allowance" stays; "= 2.5%" shows after the box from 1440 pixels wide, where the bar still fits on one row. Two rows at 1280 as before.
- Tests: `tests/plain-capture.js` also reads the Graph tab (without the template's note), the status line, the dots, the add button and the screen-reader labels, and its old-words list gains hypothesis, weight, transition and exhaustive. The plain-on check wants the dots as percentages, the allowance in the status line, the What-if cards without p-values, the toolbar at 1366 and 1440 and the end of presentation mode; the plain-off check lists the extra presentation caption as a planned difference. Browser suite: 42. Self-tests: 123. Engine stress suite: 46 (`core.js` changed only in its version string).

## 1.3.4 (2026-10-28)

Fixes and self-tests from the methods check of 27 October 2026. The engine's results are unchanged. Words, references and tests only.

- Fixed: the note of the "at least k of m" entangled template gave the wrong levels once k primaries are rejected (the graph itself was right). It now says H(m+1) is tested at α/C(m, k) and each remaining primary at (1 − 1/C(m, k))α/(m − k), with the numbers filled in and ignoring terms in ε, and that each further rejection raises H(m+1) to C(r, k)/C(m, k) of α. It says when the template is the k-out-of-n gatekeeping procedure of Xi and Tamhane (2014): for k = 1 and k = m − 1 only. New Self-test I checks the levels for eight (m, k) pairs and the note text for five.
- Correlation help (Power tab, and the parametric test in the Test tab): the many-to-one formula assumes a common variance; for unequal variances the help points to Pigorsch, Hothorn and Konietschke (2025, eq. 4). The subgroup formula √γ assumes the outcome varies equally in the subgroup and the rest; the help now gives the formula for unequal standard deviations and says the subgroup and the rest are uncorrelated (Thomas, Bornkamp, Posch and König, 2020, p. 58).
- The message for a correlation matrix that is not positive definite now also names the singular case, as for a full population, a subgroup and its complement, and suggests leaving one of them out. Test tab, Power tab and Compare tab.
- Graph tab status line: a graph whose rows sum to 1 can fail to be alpha-exhaustive when some hypotheses pass level only among themselves. The line now gives the secondary pair in truncated Holm and a secondary family that passes level only within itself as examples.
- Parametric test help: on an equally weighted Holm graph whose hypotheses form one block, the test is step-down Dunnett (Koenig et al., 2025, p. 4). The two-sided refusal cites Bretz et al. (2013) beside the gMCP manual.
- Template notes: Hung and Wang now says H2,S can be rejected without H2,NI whenever ν > 0 and τ > 0 (Guilbaud, 2011, p. 930). Efficacy and safety now says Koenig et al. (2025, Fig. 5 and Table 7) use the same graph for a primary and a secondary endpoint with three doses.
- About: the note on Xi and Bretz (2019) now says the paper tests its graph with the truncated Hochberg and Hochberg procedures (p. 5271, eq. 1), while the app's weighted Simes closure is a Hommel-type test that gives the paper's result for its section 5.1 example. Seven new references: Maurer, Bretz and Posch (2022); Bretz et al. (2013); Koenig et al. (2025); Pigorsch, Hothorn and Konietschke (2025); Thomas et al. (2020); Xi and Tamhane (2014); Guilbaud (2011).
- Plain language on: the sentence "It is allowed a 2.5% chance of wrongly claiming at least one success across all of them" (Graph tab and Test tab) now ends "whichever of the questions truly have no effect". With Plain language off the page is unchanged.
- Eleven new literature self-tests: Wang and Ting (2014), Figs. 2 to 4 and Table 1; Wang et al. (2015), Table 1, all 20 results (row 5 under serial gatekeeping is printed as H1 only; Holm rejects all four); Koenig et al. (2025), Table 6 (step-down Dunnett adjusted p-values) and Table 7 (closure weights of the efficacy and safety graph); Ristl et al. (2024), p. 606; Guilbaud (2011), the default graph of Fig. 1 and the levels of Fig. 2A; Zhang, Quan, Ng and Stepanavage (1997), Table 6; Xi and Tamhane (2014), Table III; Rauch and Beyersmann (2013), Figs. 2 and 3; Giacalone et al. (2018), Tables 1 and 2 (22 adjusted p-values); Maurer, Bretz and Posch (2022), Algorithm 1, the "otherwise 0" case. Self-tests: 123. Browser suite: 42. Engine stress suite: 46.
- User guide: the Power tab section says to enter each power as if that test were the only one, at the full alpha, also for binary endpoints, and that z tests read slightly high with fewer than about 30 patients per group.

## 1.3.3 (2026-10-27)

One new literature self-test, planned for 1.3.1 and held back for the paper.

- Hommel and Bretz (2008), Biometrical Journal 50:657-666, section 4: Table 1 (p. 662), the weights of the fallback procedure for every intersection hypothesis with three hypotheses, including the three index sets that do not exhaust alpha; the Wiens and Dmitrienko improvement (improved fallback I) as Table 1 divided by its row sums; the numerical example (p. 662) at alpha 0.05 with p = (0.02, 0.015, 0.06) and (0.06, 0.015, 0.02), which the fallback and its improvement answer with H2 alone and then with H2 and H3 while Holm rejects two in both; and the two-hypothesis statement (pp. 661 to 662) that weighted Holm rejects H1 where the fallback does not. All exact. Self-tests: 111.
- `R/validate-hommel-bretz-2008.R`: the same checks in graphicalMCP for a machine with the package, printing each value beside the paper's.
- No change to the page itself.

## 1.3.2 (2026-10-27)

One switch instead of two, after a review of 1.3.0. The Advanced features box is gone and everything shows by default. Plain language is now the clinician view, on every tab.

- With Plain language off, every tab, template, section and export is shown, as 1.3.0 was with Advanced features on. New users see everything.
- Plain language ticked still rewords the Test tab, the drawing, the hint, presentation mode and the toolbar (1.3.1). It now also hides what Advanced features off hid in 1.3.0: the Matrix, Power and Optimise tabs; the four statistician-only templates; Test type, order analysis, adjusted p-values, Paste all p-values, Teaching tips; Join or extract, Add a transition from a list and the component buttons of an entangled graph; the Import menu item; the LaTeX, R and SAP exports.
- The box moved from the Test tab to the foot of the side panel and the More menu (the two places the Advanced box was), so it works on every tab. The Test tab line "change it under advanced features" and the Export note "Show advanced features" now say "Untick Plain language". Help says where the switch is.
- Fixed: unticking Advanced features on the Matrix, Power or Optimise tab left that panel on screen (1.3.0; `setAdvanced` set `activeTab` without `setTab`). Ticking Plain language on one of those tabs now moves to the Graph tab properly. A hidden tab opened by code (Import, a multigrain result file) stays on the Graph tab and says so.
- A browser that stored `mgs-adv` from 1.3.0 or 1.3.1 is not affected: the key is no longer read. `mgs-plain` is kept, so a user who had Plain language on opens in the clinician view.
- Tests: `tests/plain-off-1.3.0.json` retaken from 1.3.0 with Advanced features on; new `tests/views-1.3.0.json` with `tests/view-capture.js` and `tests/make-views-snapshot.js`; two new browser checks (the clinician view hides exactly what Advanced off hid, and the tab bug); 13 existing checks updated. Browser suite: 42. Self-tests: 110. Engine stress suite: 46 (`core.js` changed only in its version string).

## 1.3.1 (2026-10-27)

Plain-language mode in clinician words, after the clinician test pack (15 October) and the pilot on 1.1.5 (22 October). With Plain language off, every word on the page is as in 1.3.0. The Hommel and Bretz (2008) section 4 self-test, planned for this release, moves to the next one.

- With Plain language ticked and the Bonferroni step-through: one phrase throughout, "claimed" (or "claimed as successes"), and each hypothesis's "share" of the allowance as a percentage. This covers the Test tab (the line above the table, the table, the notes under it, the result card), "What would it take?", the What-if line, the labels under the circles, the hint over the drawing, the messages when a circle is clicked too early, the presentation captions and the toolbar. The table becomes Question, p-value, Share at the start or Share now, and Result; the weight column is hidden. The plain-language box says "claimed as successes" instead of "confirmed as successes".
- The step log becomes "Show the sums (for the statistician)", closed by default, with the same sums inside. A "Show the sums" button under "What has happened so far" opens it.
- What-if buttons read "If it succeeds", and "Wait…" while a share moves, so a quick second click is not taken for a fault.
- Run test shows "Running the test: step 2 of 3." while it runs.
- A tip in the plain-language box asks for descriptions while every description is empty.
- Toolbar: "Allowance" for α (the percentage is in the hover text) and "one direction" or "both directions" for one-sided or two-sided p-values. The approved "= 2.5%" read-out was left out: the toolbar would wrap onto two rows on most laptop screens. The Test tab and the result card give the percentage.
- Ticking Plain language now also redraws the drawing, the hint, the presentation caption and the toolbar; before, they kept the old words until the next click.
- Closed tests (Simes, Simes within groups, parametric), the Advanced-only sections and the Graph tab keep their statistical words. The closed-test sentences in the plain-language box say "claimed" and "passes the check".
- Browser suite: 40 checks (two new). `tests/plain-off-1.3.0.json` holds the 1.3.0 text of the Test tab, drawing, hint, toolbar and presentation mode for the clinician set-up (two doses, two endpoints; p = 0.004, 0.009, 0.011, 0.03), saved before any change by `tests/make-plain-snapshot.js`. One check compares the page with Plain language off against it; the other finds no "rejected", "level", α, ≤ or one-sided p with Plain language on, and checks "Show the sums", "Wait…", the step count and the tip. `tests/plain-capture.js` drives both. Self-tests: 110. Engine stress suite: 46.

## 1.3.0 (2026-10-27)

Optimise with multigrain (Spiers, Grayling, Wheeler and Mander, 2026, arXiv:2609.19994; the multigrain R package 1.0.0), stage 6. Route A: the app writes an R script, the user runs it, the app opens the result. Advanced features only.

- Engine: a parser and evaluator for gain functions in multigrain's `trial_success()` form (`r1`, `r2`, ..., `+ - * /`, `&&`, `||`, `and`, `or`, brackets), with plain refusal messages. The usual precedence; multigrain 1.0.0 reads `&&` and `||` before `*` and `+`, so the R text brackets every operation (checked against multigrain's own translation on 1,500 random gains: 0 mismatches) and adds `+ 0 * rk` for hypotheses the gain does not use. Elicitation of a gain from scores and an anchor answer (section 2.4, eq. 5, p. 8). Expected gain by simulation (eq. 3, p. 5) with noncentrality from the nominal power (eq. 9, p. 10); the power simulation tallies the gain alongside any, all and the number rejected.
- Optimise tab, five numbered sections: power and correlation (shared with the Power tab); the gain function window (quick rules, build from values, write your own) with a reading in words, refusals with the character marked, a negative-gain warning and the gain for every set of rejections; fixed and free parts (locks in the Matrix view, "only optimise transitions that already exist", a summary, and multigrain's own constraint rules with one-click fixes); the expected gain of the current graph; and the R script writer (simulated trials, threads, global search, start from the canvas, file name; Copy and Download). The Power tab shows the expected gain once a gain function exists.
- multigrain's constraint rules, read from its validation code (R/graph_constraint_validation.R, R/hyp_constraint_validation.R, R/trans_constraint_validation.R): something must be free; fixed parts add up to at most 1; a fully fixed weight vector or row must add up to exactly 1; a partly fixed one must not already add up to 1; no vector or row may have exactly one free value. The app's rules agree with the package's `graph_constraint()` on 150 random patterns. With two hypotheses multigrain fixes both transitions at 1.
- The script: `simulate_pvalues()`, `trial_success()`, `graph_constraint()` or `graph_constraint_free()`, `graph_optimise()` with the canvas graph as a starting point, `print(res)`, and `sketchpad_json()` copied in so one file is enough. Argument names were read from the package source. Run on 27 October with a real multigrain installation: local search 2.1 s with 1,000,000 trials and 4 threads; the app's fresh estimate of the returned graph's expected gain agreed with multigrain's value within simulation error.
- `R/multigrain-to-sketchpad.R`: `sketchpad_json()` gains `inputs` and `start` and writes an optional `optimisation` block (gain, multigrain's expected gain and powers from `$power`, `opt_source` and `graph_valid` from `$solution`, `global_search`, the inputs and the starting graph; layouts read from a real run). Fields missing in older multigrain versions are left out.
- Opening a result: the gain and the inputs are taken over, the starting graph is kept in Compare as "Starting graph (multigrain)" and chosen as graph B, a fresh estimate runs, and the Optimise tab shows the note (multigrain's expected gain against the fresh estimate with the difference, flagged beyond simulation error and the small expected optimism; multigrain's powers; the solution source; one click to the Compare tab). multigrain's 0.001 weights and transitions are shown as ε; every symbolic edge label on the canvas now shows its number on hover.
- Sharing switch: the gain function and multigrain's numbers leave the app in a saved file, share link or the SAP text only when "Include the gain function and multigrain's result" is ticked (Export tab and the note). Off, the file and link carry the graph alone.
- SAP text: a "Choice of the graph" paragraph (method and package version, planning assumptions, number of simulated trials, multigrain's expected gain and marginal powers, the gain function or a note that it is withheld, p. 19; that the optimisation chose the weights only), a Table X.4 when the correlations differ by pair, and two references. If the graph was edited after opening, the paragraph says so.
- About: a check note on optimised graphs; references for Spiers et al. (2026) and multigrain. Help: an Optimise entry. Exchange-format help: the optional block.
- Self-test: 8 new checks, 110 in all (multigrain help-page gains for every rejection pattern; precedence and bracketing; unused hypotheses in the R text; refusals; the osteoporosis elicitation, p. 8; Example 3's elicitation, p. 14; Example 3 Table 4 and Example 4 Table 5 expected gains, p. 16).
- Engine stress suite: 46 checks (12 new: 3,000 random gains against JavaScript's own evaluation; R text round trip; gain tally against the existing tallies; 300 random elicitations; Tables 4 and 5 at 500,000 trials; the embedded `sketchpad_json()` against the R file; script snapshots on 60 random graphs; the five constraint rules; 150 random constraint patterns against multigrain's validator and a dry run of the script with multigrain's validators, both when R and `MULTIGRAIN_R` or an installed multigrain are available; the exchange-format block and ε; the SAP paragraph, the switch, saved files and links). Browser suite: 38 checks (five new or extended). New in `tests/`: `multigrain-constraints-check.R` and `multigrain-dry-run.R`.
- Not in this stage: Bayes gain over scenarios or priors (S1), sample size minimisation (eq. 7), group sequential gains (eq. 8), Simes and parametric optimisation (multigrain optimises the weighted Bonferroni graph).

## 1.2.0 (2026-10-26)

Entangled graphs (Maurer and Bretz, 2013, Statistics in Medicine 32:1739-1753), gMCP parity stage 3.

- Model and engine: an entangled graph is n component graphs on the same hypotheses with component weights c (sum at most 1). Each hypothesis is tested at α Σ c_h w_hi and a rejection updates every component (Algorithm 1, p. 1743); closed tests use the intersection weights Σ c_h w_hi(J) (Algorithm 2, p. 1745), so Simes, Simes within groups and the parametric test run as full closures on an entangled graph (p. 1746), as do adjusted p-values, order analysis, What would it take and the power simulation. Validation per component, c between 0 and 1 with sum at most 1; alpha-exhaustive when the sum is 1 and every component with positive c is exhaustive (p. 1745); components with one transition matrix reduce to a single graph (Appendix A, p. 1752).
- Canvas: a component bar (Graph 1, Graph 2, ..., All) above the canvas. One component is edited at a time; names, positions, colours, groups and p-values are shared. The All view overlays every component with one line style each and the vector of weights at each hypothesis (Fig. 3, p. 1747; Xi and Bretz, 2019, Fig. 5), read only. Advanced features: add and remove components, edit c (symbolic allowed), keep one component as an ordinary graph, reduce to one graph, make any graph entangled. Join and extract are off for entangled graphs.
- Test mode opens on the All view; the step log gives what each open hypothesis receives from each component; the flow animation runs per component; rejected hypotheses keep their weight vector; Design returns to the component being edited.
- Matrix tab: a c row and the weights and transitions of every component, all editable. Import of gMCP code with `new("entangledMCP", subgraphs = list(...), weights = c(...))`.
- Templates, picker group "Entangled graphs": Fig. 2 (two doses with memory; gMCP `Entangled1Maurer2012`), Fig. 4(b) (the same as two chains; `Entangled2Maurer2012`), Fig. 5 (recycling between the doses, γ1 and γ2, p. 1749), parallel gatekeeping with truncated Holm (Xi and Bretz, 2019, section 5.1 and Fig. 5). Advanced: truncated Holm for any m (section 5.3.1, p. 1750; Dmitrienko, Tamhane and Wiens, 2008) and at least k of m primaries (section 5.3.2 and Fig. 6, p. 1751; Guilbaud, 2018, Example 11 and Fig. 5(b) for 2 of 3), one component per set of k primaries.
- Default graph (Matrix tab, advanced): any graph of up to 6 hypotheses as fixed sequences with weights (Burman, Sonesson and Guilbaud, 2009), by the decomposition of Appendix A, pp. 1752-1753, drawn as in Fig. 4(a), p. 1748. A box hides sequences with weight below 1/100, which gives the ε-free picture for graphs with ε edges. Copy as text; make the equivalent entangled graph of chains. Import box for sequences typed as `H1 > H3 > H4 > H2 > H5 : 1/2`.
- Exports: JSON version 2 (top-level graph is component 1, so older versions open that graph; `ent` holds everything); share links carry the components. gMCP code builds the components with `matrix2graph()`, joins them as an `entangledMCP`, prints `generateWeights()` beside the Sketchpad's intersection weight table and tests with `gMCP()` (Bonferroni; gMCP rejects at p < level, the Sketchpad at p ≤ level; gMCP has no Simes or parametric test for entangled graphs, noted in the code). graphicalMCP has no entangled graph object: the code builds each component, gives the weight table and a Bonferroni closed test by hand in base R. The Power tab's R code uses gMCP's `calcPower()` with `getWeights()`, `getMatrices()` and `alpha * graph@weights`. SVG, PNG, TikZ and beamer draw the All view with the line styles and a key; beamer captions give the per-component hand-ons. SAP text: procedure, allocation and propagation per component with the combined rule, Table X.1 with a weight column per component, one transition table per component, Maurer and Bretz (2013) in the references.
- Compare tab: entangled graphs are drawn in the All view; weights compared are the combined weights with each component's weight in brackets; transitions are compared component by component, an ordinary graph counting as Graph 1; the entangled templates can be chosen as B.
- About: entangled graphs taken out of "Not covered"; a check note on gMCP's strict inequality and the closed tests; references for Xi and Bretz (2019) and Burman, Sonesson and Guilbaud (2009).
- Self-test: 16 new checks, 102 in all: the Fig. 2 matrix (p. 1746); the plan's self-tests B to H (Fig. 3 sequence and levels; the Fig. 1(a) contrast; Fig. 4(b); Fig. 5 at γ = 1/2 and at γ = 1; at least 3 of 4 (Fig. 6); Holm as six sequences and the Appendix A reduction; Guilbaud's 2 of 3; Xi and Bretz section 5.1 closed Simes with the intersection weights); gMCP code import; JSON and link round trip; validation and exhaustiveness (Fig. 2 with ε = 1/1000 is not exactly exhaustive: the ε share reaching a leaf is lost); 200 random entangled graphs (float shortcut = exact step-through = closed Bonferroni = adjusted p, order-independent); templates (Fig. 5 against self-test D, truncated Holm levels α/3, (γ/2 + (1 − γ)/3)α, (γ + (1 − γ)/3)α); component switching with hidden symbolic ε; the default graph (Holm m! sequences at 1/m!, the four hierarchies of p. 1749, Fig. 4(a) from Fig. 2, 100 random graphs reproduce the Algorithm 2 weights from the sequences and from the entangled graph of chains, text import round trip).
- Engine stress suite: 34 checks. Browser suite: 34 checks (four new steps: design and test mode, exports, Compare, default graph; the self-test count check now reads "N of N" with N at least 86).
- `R/validate-entangled-1.2.0.R`: seven cases (self-tests B, C, D, E, G and the truncated Holm levels) with the gMCP `entangledMCP` test and `generateWeights()` comparison on a machine with Java, and a base-R Bonferroni closed test on the exported weight tables that runs anywhere. The base-R part was run: all seven agree with the self-tests.

## 1.1.7 (2026-10-26)

Four new templates (part 5 of the plan that followed the methods check of 22 October).

- Weighted Holm for any number of hypotheses (Bretz et al., 2009, p. 594). A start panel card and a template picker entry ("Weighted Holm for any m") ask for the initial weights, which must add up to 1 (at least two positive), and build the transitions w_j/(1 − w_i) as exact fractions. A zero weight is allowed. The weights box on the start panel and in the Graph tab now serves both this and improved fallback I. The note says that gMCP's `BonferroniHolm(n, weights)` and graphicalMCP's `bonferroni_holm_weighted()` keep equal transitions 1/(m − 1), a different graph, so the R exports write the matrix in full.
- Two doses, three ordered endpoints: Bretz et al. (2009) Fig. 14 left ("each dose in sequence") and right ("shared between doses"), in the main picker group. The same graphs are Figs. 4 and 5 of Minini, Paux and Dmitrienko (2026). Drawn as a six-node cycle so that no transitions cross.
- Efficacy and safety for three treatments (Bretz et al., 2009, Fig. 8), with efficacy and safety bands. Advanced features only.
- Hung and Wang (2010) Fig. 1: non-inferiority then superiority on two endpoints, with variables ν, τ and ω (default 1/2) and a note on the τ = ω = 1 choice (p. 754). Advanced features only. Checked against the figure: gMCP's `HungEtWang2010` puts its tau on the H1,S → H2,NI edge, the other way round, so the note gives the mapping `HungEtWang2010(nu = ν, tau = 1 − τ, omega = ω)`.
- The picker group "More from gMCP" is now "More templates". Entries for advanced features only are taken out of the picker in simple mode and put back in advanced mode.
- About: references added for Hung and Wang (2010), Guilbaud and Karlsson (2011), Li and Zhou (2021) and Minini, Paux and Dmitrienko (2026).
- Self-test: four structural checks with exact weights and transitions, exhaustiveness, validation and worked p-values (Dmitrienko, Wiens and Westfall, 2006, Table 1, and Guilbaud, 2018, Example 6, on the weighted Holm generator; the two p. 754 statements of Hung and Wang; the Li and Zhou, 2021, Fig. 7 scenarios on the Fig. 14 templates; the Fig. 8 run from the methods check). 86 checks in all.
- Engine stress suite: 34 checks (the weighted Holm generator and the three fixed templates are in the template and exhaustiveness loops). Browser suite: 30 checks (new step for advanced-only picker entries).
- `R/validate-templates-1.1.7.R`: graphicalMCP runs of the four templates' self-test p-values, to be run on a machine with graphicalMCP.

## 1.1.6 (2026-10-23)

Follows a methods check of the app against 61 papers (22 October 2026): no engine fault was found in 232 checks. The changes are wording, one new template entry, help text and self-tests.

- Improved fallback I for any number of hypotheses. A start panel card and a template picker entry ("Improved fallback I for any m") ask for the initial weights, and the last hypothesis's return transitions are worked out from them (w_i / (w_1 + ... + w_(m-1)), Wiens and Dmitrienko, 2005, section 3.2; the same rule as graphicalMCP's fallback_improved_1). Weights can be typed as fractions, decimals or `c(...)` from R. The three-hypothesis template in the "More from gMCP" group keeps return transitions of 1/2 and 1/2 whatever the weights, like gMCP; its note now says so. The start card pictures draw return arrows as arcs.
- Reference and attribution fixes in the About panel and template notes: the two Maurer and Bretz (2013) papers (entangled graphs, Statistics in Medicine; group sequential designs, Statistics in Biopharmaceutical Research) are cited by journal and both listed; Benjamini and Heller (2007) credited with the one-sided normal example only, and Kling (2005) with the PRDS result, as Bretz et al. (2011) cite them; γ₁ and γ₂ named as the symbols of Maurer, Glimm and Bretz (2011) and Bretz, Maurer and Hommel (2011) in the successive template notes; new entries for Brannath et al. (2009), Huque, Dmitrienko and D'Agostino (2013), Strassburger and Bretz (2008), Guilbaud (2008, 2018), Klinglmueller, Posch and Koenig (2014) and the EMA (2017) draft guideline; the "Not covered" note names the papers for each gap.
- Help text added. Power tab and parametric Test tab: what correlation to enter (two doses against one control, full population and subgroup, two endpoints on the same patients, tetrachoric for binary endpoints; Bretz et al., 2011; Li, Deng and Ting, 2023; Zhao, Dmitrienko and Tamura, 2010; Westfall et al., 2008). Fixed sequence notes: the order is the whole design, and Holm is often safer with poor effect estimates (Zhang, Wang and Troendle, 2015; Paux and Dmitrienko, 2018). Power tab: the mean of each z statistic is Φ⁻¹(1 − α) + Φ⁻¹(power) with the trial's one-sided α (Xi and Chen, 2024, eq. 2). Test tab, Bonferroni test: a hypothesis is rejected when its p-value is at or below its level (Bretz et al., 2009, Algorithm 1). Parallel gatekeeping note: published "Bonferroni gatekeeping" comparisons often use the ε-improved version (Bretz et al., 2009, Fig. 12).
- SAP text: the "Interim analyses" placeholder now says that group sequential boundaries come from the spending function at the local level, not by scaling (Maurer and Bretz, 2013, SBR, section 4), and that a secondary hypothesis is not tested at the full α once its primary is rejected at an interim (Glimm, Maurer and Bretz, 2010; Maurer, Glimm and Bretz, 2011, section 3.1). The three papers are in the SAP reference list.
- Power tab and Compare tab: when a correlation entered as 1 is set to 0.999999 so that the simulation can run, the result text says how many pairs were changed.
- Self-test: 25 more worked examples checked against their sources with page numbers (82 checks in all): improved fallback I for any m (Wiens and Dmitrienko, 2005, Table 1; Guilbaud, 2018, Example 6); Bonferroni step-through and templates (Ding, Li and Wu, 2025; Dmitrienko, Wiens and Westfall, 2006, Table 1; Guilbaud, 2018, Examples 4 and 5 and section 4.3.4; Li and Zhou, 2021, Fig. 7 on Bretz et al., 2009, Fig. 14; Maurer, Glimm and Bretz, 2011, sections 4.2 and 4.3; Maurer and Bretz, 2013, both papers; Wiens and Dmitrienko, 2005, section 4; Wolf and Zhou, 2021, Example 2; Wiens, Dmitrienko and Marchenko, 2013, weighted Holm rule; Guilbaud and Karlsson, 2011, Example 2); closed tests (Lu, 2016, with a case that separates the Simes-within-groups rule from the eq. 8 mixture; Kundu et al., 2026, Tables 2 and 3; Hommel, 1988; Meijer, Krebs and Goeman, 2019; Tamhane and Gou, 2018, section 5.3; Xi and Bretz, 2019, Figs. 6A and 6B); parametric (Millen and Dmitrienko, 2011, pp. 21-22; Zhao, Dmitrienko and Tamura, 2010, Fig. 1; Slepian, 1962, orthant probabilities); power (Bretz, Maurer and Hommel, 2011, Table I, three of its 14 cases, the rest in the code; Xi and Chen, 2024, Tables 1 and C2; Zhan et al., 2022, Table 3).
- Engine stress suite: 34 checks (the template and generator checks cover improved fallback I for any m). Browser suite: 29 checks (a new step for the weights box; the Power step checks the capped-correlation text).

## 1.1.5 (2026-10-21)

- Self-test: ten more worked examples, each checked against its source with page numbers. Bretz et al. (2009) Figs. 9 and 10 (ε edges). Bretz et al. (2011): Example 1 and Table 1, Fig. 3, the section 3.3 Simes example, the parametric constant c = 1.0783 and the truncated Holm example in section 4.1. Bretz, Maurer and Hommel (2011): the final levels and edges in section 3.3. The gMCP parametric vignette and the graphicalMCP closure vignette. 57 checks in all.
- Correlations: when some correlations cannot all hold at once (the matrix is not positive definite), a red message names the hypotheses involved. In the Test tab this replaces the error that appeared only on Run test; in the Power tab it appears as soon as you leave the box.
- Test tab: with a Simes test, a warning when a negative correlation is entered in the Power tab or the Test tab. For Simes within groups, only pairs in the same group count.
- Phone: Fit places the graph below the hint box, so the hint no longer covers the top of the graph. The view refits when the window changes width, unless you have zoomed or moved it.
- Engine stress suite: one new check (correlation conflicts, 34 checks). Browser suite: one new step (correlation checks and the Simes warning, 28 checks); the phone step also checks the hint box and the resize rule.

## 1.1.4 (2026-10-21)

- SAP / protocol text rewritten after a review against the primary papers, the FDA guidance on multiple endpoints (2022) and published SAPs.
  - Corrected citations: the weighted Simes test's validity (Benjamini and Heller, 2007; Benjamini and Yekutieli, 2001; Bretz et al., 2011, section 3.3) in place of Sarkar (1998); the "Simes within groups" rule credited to gMCP and contrasted with Bretz et al. (2011, eq. 8); the parametric test credited to Xi et al. (2017, eq. 6) only, with its difference from the common constant of Bretz et al. (2011, eq. 3); upscaling credited to gMCP (Simes) and Xi et al. (2017, section 4.2) (parametric).
  - The propagation sentences now say they describe the initial graph, and that later proportions change.
  - New parts: numeric initial levels, gatekeeping wording for weight-0 hypotheses, conclusions, interim analyses, reporting, a flag for graphs that are not alpha-exhaustive, the meaning of ε edges, a direction rule for two-sided p-values, a correlation table for the parametric test, technical details for closed tests, and a separate reference list.
  - Facts the graph cannot hold are left as [square-bracket placeholders]; tables and the figure are numbered [X.1], [X.2], [X.3] and [X].
- gMCP R export (parametric test): a note that gMCP uses one constant for all blocks, while the Sketchpad and graphicalMCP use one per block.
- The same citation corrections in the Test-tab help (Simes, parametric, upscale) and the help and About panels. About reference notes corrected: Bretz et al. (2011) no longer credited with the Simes within groups rule used here; Hommel and Bretz (2008) no longer credited with improved fallback II (that graph is Bretz et al., 2009, Fig. 11).
- About: new notes on the free combination condition and restricted hypotheses, on two-sided p-values in closed tests, on closed tests with graphs that are not alpha-exhaustive, and on the regulatory context (FDA 2022, EMA 2002). Seven references added.
- Test tab: a warning line when a closed test (Simes, Simes within groups or parametric) is used on a graph that is not alpha-exhaustive. A hypothesis can then be rejected while the hypotheses that pass alpha to it are not. The line also says when upscaling changes the procedure.
- Test tab: a warning line when a closed test is used with two-sided p-values. It controls the two-sided error rate, not a one-sided rate of alpha/2 for claims of benefit.
- CITATION.cff: affiliation now "Newcastle University and GSK", matching the About panel.
- Firefox: a mouse-wheel notch now zooms about as much as in Chrome and Safari (Firefox reports the wheel in lines, not pixels).
- iPhone and other touch screens: text boxes use 16px text, so Safari no longer zooms the page in when one is tapped.
- Self-test: 47 checks (one new SAP check). Engine stress suite: one new SAP check over random graphs. Browser suite (27 checks): the zoom step also checks a Firefox-style wheel notch, and a new step checks the two Test-tab warnings.

## 1.1.3 (2026-10-21)

- The author's name at the top of the page links to her LinkedIn profile (opens in a new tab); the About panel links to it too.
- The author's ORCID iD is shown in the About panel and listed in CITATION.cff.

## 1.1.2 (2026-10-21)

- Author's name shown under the title at the top of the page, at every screen width.

## 1.1.1 (2026-10-16)

- Author shown in the footer and the About panel.
- About panel and citation link to the GitHub repository.
- Example weights in the exchange-format help changed to 0.5.
- Tested in the Safari engine (WebKit): all automated checks pass; simulation and parametric results identical to the Chrome engine.

## 1.1.0 (2026-10-14)

- Compare tab: keep copies of the graph on the canvas; compare it with a kept graph, a template or a pasted graph. Shows both pictures, the weights and transitions that differ, whether each is alpha-exhaustive, the test result on the same p-values, and the power on the same simulated trials (common random numbers) with the difference and its paired standard error. Hypotheses matched by label or by position.

## 1.0.0 (2026-10-14)

First public version. Internal builds 1 to 14 preceded it.

- Literature audit against the primary papers; corrected template attributions and edges (improved fallback I and II), SAP text for closed tests, the "Simes within groups" description and the parametric R export; the parametric intersection test now follows Xi, Glimm, Maurer and Bretz (2017), equation 7, with the Monte Carlo standard error shown.
- One-sided / two-sided p-value setting; alpha-exhaustiveness checked through the closure.
- Stress test: engine (32 checks) and browser (25 checks) suites; eight bugs fixed, including p = 0 with weight 0, parametric p-values outside their exact bounds, spaces inside weights, damaged share codes, missing messages in Design mode, the stale notice for power results.
- Fonts embedded; no network requests. About panel with version, citation, licence, limitations and references.
