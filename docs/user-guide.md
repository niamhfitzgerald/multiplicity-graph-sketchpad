# Multiplicity Graph Sketchpad User Guide

Niamh Fitzgerald · version 1.8.5

The Sketchpad draws, tests and explains graphical multiple testing procedures (Bretz et al., 2009) in the browser. Nothing you enter leaves your computer. Visits to the live page are counted without cookies (GoatCounter). This guide covers how to use the Sketchpad.

New to the Sketchpad? The one-page [quick start](quick-start.md) takes you from opening the page to a tested graph, and shows where to click for nine common tasks. The first line of Help (the **?** button) links to it too. The last line of Help gives an email address for questions and fault reports.

The Sketchpad opens with every feature showing: the Graph, Matrix, Test, Power, Optimise, Compare and Export tabs. One switch, **Plain language** (at the foot of the side panel, or in the More menu), turns on the clinician view, with everyday words and only the parts a clinical team needs. See "Explain It to a Team". The setting is remembered.

## Draw a Graph

Start from a template or from an empty canvas. The template picker in the toolbar loads Bonferroni-Holm, weighted Holm, fixed sequence, fallback, parallel gatekeeping, the two doses, two endpoints example (simple successive II) and the two doses, three endpoints graphs (Bretz et al., 2009, Fig. 14 left and right). On an empty canvas the start panel also lets you choose how many hypotheses the first five templates have.

**Improved fallback I for any m.** The start panel card, and "Improved fallback I for any m" in the template picker, ask for the initial weights before building the graph. Type them separated by commas, as fractions or decimals (for example `1/2, 3/10, 1/5`, or `c(0.5, 0.3, 0.2)` pasted from R). The number of weights sets the number of hypotheses. The last hypothesis's return transitions are worked out from these weights, so the graph is the Wiens and Dmitrienko procedure for the weights you typed. If you change the weights afterwards, the return transitions stay as they were, so use the entry again. The three-hypothesis "Improved fallback I" entry in the "More templates" group keeps return transitions of 1/2 and 1/2 for any weights, like gMCP.

**Weighted Holm for any m.** The "Weighted Holm" start card and "Weighted Holm for any m" in the template picker work the same way. Type the initial weights, which must add up to 1, and the transitions are worked out from them (each hypothesis passes its level to the others in proportion to their weights). At least two weights must be positive. As with improved fallback I, editing the weights afterwards does not change the transitions, so use the entry again.

**Two doses, three endpoints.** Two picker entries load the Bretz et al. (2009) Fig. 14 graphs: "each dose in sequence" (left) and "shared between doses" (right). Hypotheses H11, H12, H13 are dose 1 on endpoints 1 to 3 and H21, H22, H23 are dose 2; the graph note explains the transitions.

- **Add a hypothesis:** double-click empty space, or press + Hypothesis.
- **Rename or reweight it:** double-click the top half of the circle (or box) to rename, the bottom half to change the weight. Weights can be decimals (0.25) or fractions (1/3); fractions are kept exactly.
- **A box the page cannot use:** a weight box cannot be left empty. Type 0 for none. If a box is empty, or the page cannot read it, a red line under the box says so, and the old value stays. On the drawing the editor stays open with the line under it; Esc cancels. A word that is not a number becomes a variable (see "Variables and ε Edges").
- **Connect two hypotheses:** drag the blue dot of one onto the other, or click the dot and then click the target. Type the transition weight and press Enter. Esc cancels.
- **Change a transition:** click its arrow or label, then edit the weight in the Graph panel, or click the label again to edit it on the canvas.
- **Bend an arrow:** drag its weight label, or use the curvature slider in the Graph panel.
- **Remove:** select, then press Delete. Undo and redo with the arrow buttons or Ctrl+Z and Ctrl+Y.
- **Matrix tab:** edit the weight vector and transition matrix as numbers. It stays in step with the canvas.
- **Fit:** the Fit button fits the whole graph in view. The view also refits by itself when the window changes width, unless you have zoomed or moved it. It always refits when the side panel moves below the drawing or back, for example when you turn a tablet. In presentation mode it also always refits when you turn a phone or tablet. On a phone, and on a narrow drawing such as an iPad held sideways, the hint box sits under the toolbar and the graph is fitted below it.
- **Description and group:** each hypothesis has optional fields such as "dose 1, primary endpoint" and "primary". They feed the plain-language text, the SAP text and the group bands on the canvas.
- **Title:** type a title in the box at the top of the Graph tab. It shows above the graph on the drawing and in the pictures, and it is the frame title of the beamer frames. It is saved with the graph, in share links and in kept copies. Loading a template clears it.
- **Shape:** under the Title box, choose **Circles** or **Boxes**. Boxes are rounded rectangles. Both shapes widen to fit a long label, in Latin, Greek, Cyrillic, Chinese, Japanese or Korean letters. The shape is for the whole graph, on the drawing and in every picture and export. It is saved with the graph, in share links and in kept copies. Loading a template or Clear goes back to circles.
- **Keep circles round:** with **Circles** chosen, tick **Keep circles round** to stop long labels turning circles into ovals. A long label then wraps onto two or three lines inside its circle, and every circle is the same size, the size the longest label needs. It shows on the drawing and in every picture and export. It is saved with the graph, in share links and in kept copies. Loading a template or Clear turns it off. With descriptions shown, two group bands can then touch or overlap. A line under the tick, "Two group bands overlap.", says so, with a **Spread out** button: it moves the hypotheses apart until the bands are clear. Undo puts them back. Nothing moves until you press it. If one group lies between the hypotheses of another, spreading cannot separate them, and the line asks you to drag them apart.
- **Descriptions on the drawing:** tick **Show descriptions on the drawing**, under the shape buttons, to show each description under its circle or inside its box. It shows on the drawing and in every picture and export. A description shows on up to two lines of about 20 characters each. In Chinese, Japanese or Korean a line holds about 10 characters and may break between any two. A longer description is cut short with "…". To read all of it, point at the hypothesis, or select it and open Description and group. The setting is saved with the graph, in share links and in kept copies. Loading a template or Clear turns it off.

Alpha is set in the toolbar (default 0.025). If it is not a number between 0 and 1, the hint on the drawing says so and the old value stays. Next to it, say whether your p-values are one-sided or two-sided; the SAP text repeats the choice, and the parametric test accepts one-sided p-values only.

### Variables and ε Edges

Type a letter in any weight, such as `ε`, `1-ε` or `(1-γ)/2` (eps, gamma, delta, nu, tau and omega are recognised), and it becomes a variable. The Variables section of the Graph tab lists them with their values; ε defaults to 1/1000. Any other word typed in a box, such as a typing slip, also becomes a variable, set to 1/2. A line under the box (on the drawing, the hint) says so, and a warning shows under the drawing while the variable is in use. Change its value under Variables, or type a number in its place. A Greek name followed by a number, such as γ1 or eps2, gets no warning, and nor do the variables of a template, a saved file or a share link. Tests and exports use the values, and the canvas and TikZ show the symbols. "Replace variables with their values" makes the numbers permanent.

**Families tested in sequence:** set ε to 1/1000000000 under Variables, in Design mode. With the default, 1/1000, an ε edge passes on a small share early, and this can decide a result.

- In most cases a warning says so, with the value to set. It shows in three places (Plain language off):
  - Test tab: under the result of the Bonferroni test.
  - Power tab: under the powers. It also gives the power with a smaller ε. With 100,000 simulations that second number comes from the first 10,000, so it can be about 1 point out.
  - Sample size section: under the number of patients. It also gives the number with a smaller ε.
- Sometimes no value is small enough. The Power tab and the Sample size section then name none, and give the power, or the number of patients, for families tested in sequence.
- With two ε variables of different sizes, such as ε1 and ε2, the warning gives a value for each. Their ratio stays the same.
- An ε above 1/100 counts as a share that you chose. It is left as it is, and gets no warning.
- The Compare and Optimise tabs give no such warning, so set ε before you use them.
- If a p-value is 0, or below 1e-30, type 1e-20 in its place. A smaller one is still rejected early, with no warning.

### More Templates, Join and Extract

The template list has a "More templates" group: improved parallel gatekeeping (ε edges), simple successive I and general successive (γ, δ). It also has Bretz, Maurer and Hommel (2011) with three doses and two endpoints, truncated Holm (γ), improved fallback I and II, and the cycle graph (its size follows the counter on the start panel). Four graphs from published papers follow: three doses with a primary and two secondary endpoints (Xi and Brockmann, 2026), a composite endpoint and death (Huque, Alosh and Bhore, 2011), noninferiority at two margins then superiority on six endpoints (Cavender et al., 2027), and two doses with a primary and two key secondary endpoints (Maher et al., 2026). Each one has a note in the Graph tab that says what its hypotheses are. With Plain language off, the group also has efficacy and safety for three treatments (Bretz et al., 2009, Fig. 8), Hung and Wang (2010), non-inferiority then superiority on two endpoints, and the advanced chain procedure B2 (Dmitrienko and Paux, 2017). In the Hung and Wang graph, the shares ν, τ and ω are set in the Variables box of the Graph tab. In B2, the shares g1 and g2 are set there too; both start at 1/2. Under "Join or extract" in the Graph tab you can add a template below the current graph (weights are rescaled if they then exceed 1) or keep only the ticked hypotheses. Any other gMCP graph can be brought in with `sketchpad_json()` from `R/multigrain-to-sketchpad.R`, which also accepts graphMCP objects.

## Entangled Graphs

An entangled graph is several graphs on the same hypotheses, each with a weight c (Maurer and Bretz, 2013). Every hypothesis is tested at the sum of its levels across the graphs. The template picker has an "Entangled graphs" group: two doses with memory (Fig. 2), the same as two chains (Fig. 4(b)), and the version with recycling between the doses (Fig. 5, with γ1 and γ2). It also has parallel gatekeeping with truncated Holm (Xi and Bretz, 2019, Fig. 5). With Plain language off it also has "Truncated Holm for any m" (type γ and the number of hypotheses) and "At least k of m" (type `3 of 4`), and the Graph tab's "Entangled graph" section can turn any graph into an entangled one.

- **Component bar:** above the canvas, "Graph 1 (c = 1/2)", "Graph 2 (c = 1/2)", ..., "All". Click a graph to see and edit it. Names, positions, colours, groups and p-values are shared; weights and transitions belong to the graph shown. The Graph tab's hypothesis table shows the weight in the graph shown and the level over all graphs.
- **All:** every graph drawn at once, one line style each (the key is in the bar), with the vector of weights at each hypothesis, such as (1, 0). This view is read only. Pick a graph to edit.
- **Editing the components** (Plain language off): "+ Graph" adds a copy of the graph shown with c = 0; "Remove Graph k" takes one away. The "Entangled graph" section of the Graph tab edits the weights c (fractions, decimals or expressions), keeps one graph as an ordinary graph, or reduces the whole thing to one graph when every graph has the same transitions. Join and extract are not available for entangled graphs.
- **Matrix tab:** a row of component weights c, then the weights and transition matrix of every graph, all editable, including the graphs not on the canvas.
- **Test mode** opens on the All view and follows the test there; Design returns to the graph you were editing. The step log says what each open hypothesis received from each graph. Run test, Step, the order section, What would it take, adjusted p-values, the closed tests and the Power tab all work on the whole entangled graph. The Compare tab draws both graphs in the All view and compares the combined weights (with each graph's weight in brackets) and the transitions graph by graph; an ordinary graph counts as Graph 1.
- **Default graph (Matrix tab):** "Default graph: the procedure as fixed sequences with weights" shows any graph of up to 6 hypotheses as columns of fixed sequences with their weights, in the style of Maurer and Bretz (2013), Fig. 4(a). A box hides the sequences with weight below 1/100, which for a graph with ε edges gives the ε-free picture. "Copy as text" copies the sequences; "Make this an entangled graph of these sequences" builds the equivalent entangled graph, one graph per sequence.
- **Import (Matrix tab):** "Entangled graph from gMCP code" reads the R lines that build the components and the final `new("entangledMCP", subgraphs = list(...), weights = c(...))`. It also reads the Sketchpad's own R code for gMCP, from the Export tab or the Power tab; ε comes back as a number, such as 999/1000. A line break inside a name in quotes becomes a space. A line may use `<-`, `<<-` or `=`, or put the name after the value, such as `c(1/2, 1/2) -> w`; a later line can then use `w`. A name may be in quotes or backticks, such as `` `graph 1` ``. "Default graph: fixed sequences with weights" takes one sequence per line, such as `H1 > H3 > H4 > H2 > H5 : 1/2`, and builds an entangled graph of chains. Separate the hypotheses with `>` (or `→`); a name may then contain a comma, such as `H1,NI`, so the text from "Copy as text" pastes back as it is. On a line with no arrows, commas separate the hypotheses.
- **Exports:** pictures, TikZ and the beamer frames show the view on the canvas, with the line styles and a key in the All view. **Graphs side by side (PNG)** in the Export tab draws each graph on its own, with the hypotheses in the same places and the graph's name and c underneath, as in Maurer and Bretz (2013), Fig. 2. It shows in the clinician view too, and in Test mode it follows the current step. With Plain language off, a tick box under the SVG, TikZ and beamer buttons draws those three side by side as well. The beamer frames then show every graph at every step, with each graph's own level under its hypotheses. Two or three graphs sit in one row, four in a 2 × 2 grid, more in rows of three. gMCP code builds an `entangledMCP` object and tests it with Bonferroni (gMCP has no Simes or parametric test for entangled graphs); it also prints the intersection weights. graphicalMCP has no entangled graph object, so that code builds each graph and gives the intersection weights with a Bonferroni closed test by hand. For up to 8 hypotheses it also checks those weights against graphicalMCP's own `graph_generate_weights()`. The difference it prints should be 0, up to rounding. The Power tab's R code uses gMCP's `calcPower()`. Saved files keep every graph (version 2; an older version of the Sketchpad opens Graph 1), share links too. The SAP text describes each graph and the combined rule, with a table of weights per graph and one transition table per graph.

## Fix and Tidy

The bar under the canvas checks the graph as you edit. Red messages are errors (weights outside 0 to 1, a total above 1, a non-zero diagonal, a row of transitions above 1) and block testing. Amber messages are warnings (weights or rows below 1) and do not. Most messages have a one-click fix, such as "Rescale so they sum to 1".

- **Arrange (top right of the canvas):** snap every hypothesis into a circle, two rows, a line, a grid, a column, or the order of testing. Choose the spacing and whether to straighten bent arrows. Hypotheses with long labels or descriptions get more space: neighbours in a row, neighbouring rows, and every two on a circle are at least 40 px apart. Undo puts them back. On a phone, or in a short or narrow window, the menu stays inside the drawing; if it is taller than the space, scroll inside it. The page may first scroll to show it.
- **Colour:** select a hypothesis and pick a swatch or any colour. "Use this colour for every hypothesis" applies it to the whole graph.
- **Groups:** hypotheses with the same group are drawn inside a shaded band with the group name, on the canvas and in the picture exports.
- **More menu:** hints on the canvas, snap to grid, decimals instead of fractions, the colour theme, Download a picture (PNG), import, the self-test, Clear graph, and About (version, how to cite, licence, limitations and references). The version number in the footer opens About too. The self-test opens at once and runs its checks, which take several seconds; the page does not respond until they finish.

## Test the Graph

Open the Test tab and enter a p-value for each hypothesis (or paste them all at once as `c(0.004, 0.009, 0.011, 0.03)`).

- **Run test** carries out the whole procedure and shows which hypotheses were rejected.
- **Step through it** switches to Test mode without rejecting anything. Hypotheses outlined in green can be rejected now. Click one on the canvas, or press Reject in the table, in any order you like. Step rejects the one with the smallest p-value relative to its level.
- **Each node shows** its current level (weight × alpha), its p-value and whether it can be rejected. The weight moves along the arrows as it is passed on.
- **Step back, Redo and Reset** move through the steps (also Ctrl+Z and Ctrl+Y in Test mode). The step log lists each rejection, its level, where the weight went and the new weights.
- **Does the order of rejection matter?** This section counts every possible order with the current p-values and lists the orders you have tried, all with the same final result. "Try another order" starts again, once the dots have stopped.
- **What if (no p-values):** reject any hypothesis by clicking it, to show where its alpha goes.
- **Adjusted p-values** appear under the table once every hypothesis has a p-value.
- **Simultaneous confidence intervals** are in the last section of the Test tab (see below).
- **Matrix tab** in Test mode shows the weights and transition matrix after each step; switch to the initial graph with the buttons at the top.

Changing a p-value, a weight or alpha restarts the test. With either of the two Simes within groups tests, changing a group restarts it too. Back to Design returns to editing.

While a test is running, a new graph does not load (a template, Compare's Load, Open a saved graph or an import), Clear graph does nothing, and the Design button is greyed out. A change to a p-value, alpha, the test settings, a correlation, a label or a group waits too, and the box keeps its old value. The drawing says "Wait until the test has finished, then try again."

### Test Type

The default is the weighted Bonferroni test, which is the one that can be stepped through. Under **Test type** in the Test tab you can switch to the weighted Simes test; Simes within groups (Simes when every hypothesis of an intersection is in the same group, Bonferroni otherwise); "Simes within groups, Bonferroni between" (Simes within each group of an intersection, with the groups combined by Bonferroni); or the parametric test for correlated test statistics. For the two group tests, set each hypothesis's group in its panel. A hypothesis with no group is tested by Bonferroni. A file or link saved with "Simes within groups, Bonferroni between" opens in version 1.6.1 or earlier with the Bonferroni test. These run as a closed test. Run test gives the rejected set, adjusted p-values and a table of every intersection hypothesis. For the parametric test, enter the known correlations in the matrix and leave unknown pairs blank; known pairs must form complete blocks. If some correlations cannot all hold at once, a red message names the hypotheses involved. A full population, a subgroup and its complement give a singular matrix, because one statistic is an exact combination of the others. That is allowed, and a grey note says so. Enter such correlations to at least six decimal places, for example 0.707107 for the square root of 1/2. graphicalMCP refuses the rounded values, so in the exported R code write the exact ones, such as `sqrt(1/2)`. For a block of two to four correlated hypotheses the adjusted p-values are exact. For a block of five or more they come with a Monte Carlo standard error, shown above the table. For the closed tests, the upscale box matches gMCP's `upscale = TRUE`. It has no effect on the Bonferroni graph, so the gMCP code leaves it out and says so. For the weighted Simes test with the box ticked, the gMCP export uses `gMCP.extended()`, since `gMCP()` ignores the setting for that test. An amber warning line appears above the p-values with two-sided p-values, and when a closed test is used on a graph that is not alpha-exhaustive; it says what to check. With a Simes test, a warning also appears if a negative correlation is entered in the Power tab or the Test tab (for the two Simes within groups tests, only pairs in the same group count). With two-sided p-values it appears only when the Simes test covers three or more hypotheses (for the two Simes within groups tests, a group of three or more). The Power tab uses whichever test is selected, and the R exports write the matching gMCP and graphicalMCP calls. gMCP has no Simes within groups, Bonferroni between test, so for that test the gMCP code builds the graph with no test call, and the graphicalMCP code runs the test.

### Simultaneous Confidence Intervals

With Plain language unticked, the last section of the Test tab is **Simultaneous confidence intervals**. It works with the Bonferroni test and one-sided p-values. For a Simes or parametric test, two-sided p-values or an entangled graph, it shows a one-line message.

1. Open **Simultaneous confidence intervals**.
2. Choose **Which values favour treatment?** Larger values give lower bounds; smaller values give upper bounds.
3. Choose the **Distribution of the test statistics**: normal, or t. For t, enter the degrees of freedom (one value for every hypothesis).
4. For each hypothesis, enter the **Estimate** and its **SE** (standard error). Enter a **Null value** if it is not 0, such as a non-inferiority margin. The **Implied p** column shows the one-sided p-value they give.
5. If you have no p-values yet, or want the test to use these, press **Use these p-values in the test**. It fills in the p-value table.
6. Press **Run test**, or step through to the end. The bounds appear in a second table, with each hypothesis's result and the level its bound was worked out at.
7. Press **Copy table** to copy the inputs and the bounds, as text or as a table for Word.

The p-values in the table above decide the test. If an estimate and SE would give a different decision, an amber warning names both sets of rejections. Changing an estimate or SE after the test updates the bounds at once. The inputs are kept when you save the graph, share its link or undo.

## Explain It to a Team

- **Plain language:** tick the box at the foot of the side panel (or in the More menu). It works on every tab. The graph and each step are described in everyday words ("H1 starts with 1.25%. When it succeeds, it hands half of its share to H2..."), with no mention of weights, transition matrices or the familywise error rate. Fill in each hypothesis's description so the text names the endpoints; a tip says so while every description is empty.
  - The rest of the Test tab, the labels under the circles, the moving dots, the status line under the drawing, the hint, the presentation captions and the toolbar use the same words. A hypothesis is "claimed" when it succeeds. Its "share" of the allowance is shown as a percentage. The weight column is hidden.
  - The Graph tab says "question", "share" and "arrow" too. The table shows each question's share at the start and what it hands on. The panel of a question or an arrow says where its share goes when it succeeds. The boxes still take fractions such as 1/2. The template's note keeps its own words.
  - The step log becomes **Show the sums (for the statistician)**. It stays closed until you open it, or press "Show the sums" in the box, and holds the full sums.
  - In What-if mode the buttons read "If it succeeds", and "Wait…" while the share moves. A question you suppose succeeds shows "✓ Supposed (step 1)", still in green, where Use p-values shows "✓ Claimed (step 1)". "What would it take?" gives each question's share now and the most it could ever hold, with no p-values. Run test moves at the pace of Step and shows "step 2 of 3" as it goes.
  - The toolbar reads "Allowance" for alpha (with "= 2.5%" after the box on a wide enough screen), "+ Question" for the add button, and "one direction" or "both directions" for one-sided or two-sided p-values. The Test tab's first line says which kind to enter: "Enter one-direction p-values for each question, as set at the top", or "both-direction".
  - A claimed question is drawn in light green, with a green outline and a tick in a green circle. The PNG pictures show it the same way.
  - The new words apply to the Bonferroni test. With the Simes or parametric tests the statistical terms stay, rejected hypotheses stay grey, and the Test tab says "Untick Plain language to change it" under the test's name.
  - The box also hides what a clinical team does not need: the Matrix, Power and Optimise tabs, the five statistician-only templates, Test type, order analysis, adjusted p-values and pasting p-values in the Test tab. It also hides Teaching tips, Join or extract, the component buttons of an entangled graph, the Import menu item, and the LaTeX, R and SAP exports. Untick it to see everything again. If you tick it on the Matrix, Power or Optimise tab, the page moves to the Graph tab. The Compare tab still shows adjusted p-values.
- **What would it take?** For every hypothesis still open, this section in the Test tab gives its level now, the highest level it could reach, and the smallest sets of other rejections that would let it be rejected with its p-value. Press Show to outline that set on the canvas. It answers the question of how a hypothesis with a tiny p-value can still need another result first.
- **Present:** the button next to Fit hides the panels and enlarges the graph. Press the right arrow or Next to reject the next hypothesis, the left arrow to go back, R to reset and Esc to leave. The caption at the bottom narrates each step, in plain language if that box is ticked. After the last rejection the caption gives that step; one more Next shows the result, and Back from there returns to the step. While the dots are moving, and while Run test is running, Next, Back, Reset and R wait.

## Power by Simulation

The Power tab estimates how often the graph rejects each hypothesis. Enter the power each test would have on its own at the full alpha, and the correlation between the test statistics (one value for every pair, or pair by pair). Enter each power as if that test were the only one, at the full alpha, because the graph does the splitting. This is the same for binary endpoints. The simulation uses z tests, so with fewer than about 30 patients per group its power reads slightly higher than a t test or an exact test would give. Open **What to enter**, under the correlation box, for what to enter in the common cases: two doses against one control, a full population and a subgroup, two populations that partly overlap, two endpoints on the same patients, and binary endpoints. The same section appears in the Optimise tab and with the correlation matrix of the parametric test in the Test tab. If the correlations cannot all hold at once, a red message names the hypotheses involved as soon as you leave the box. A singular matrix, as for a full population, a subgroup and its complement, is allowed; a grey note says so. A correlation entered as 1 is set to 0.999999 so that the simulation can run; the result text says how many pairs were changed. Define a success rule if you want one, such as "any of H1, H2". Run simulation gives the power for each hypothesis, the chance of at least one and of all rejections, and the expected number rejected. "Keep for comparison" stores a run so you can compare designs side by side. The matching graphicalMCP code is underneath, for the test chosen in the Test tab and your success rule. If you change the graph, the test or any simulation setting after a run, a notice asks you to run again.

### Sample Size

At the foot of the Power tab, just above the R code, is a closed section, **Sample size**. Like the rest of the Power tab, it shows with Plain language unticked. It finds the smallest number of patients per group that gives your target power to succeed, with the test set in the Test tab. It uses the correlations, the success rule and the number of simulations set above it in the Power tab.

1. Set the correlations and, if you want one, the success rule in the Power tab. Without a success rule, success means at least one hypothesis rejected.
2. Open **Sample size**.
3. For each hypothesis, enter its **Effect**: the true difference divided by the standard deviation, such as 0.3. Enter 0 for no effect.
4. Enter **Patients (%)** for a hypothesis tested on part of the patients, such as 50 for a subgroup of half. Leave it at 100 otherwise.
5. Enter the **Allocation ratio, treatment to control**: 1 for equal groups, 2 for two patients on treatment for each on control.
6. Enter the **Target power to succeed (%)**, such as 80 or 90.
7. Press **Find the sample size**. A line shows how far the search has gone. Press **Stop** to end it.

The result gives the number of patients per group (with a ratio other than 1, the number on control and the number on each treatment arm, rounded up), the power to succeed there and with one patient fewer, and a range that allows for simulation error. A table gives each hypothesis's power on its own, and a small chart shows power against the number of patients.

- **Use in the Power tab** puts each hypothesis's power on its own at that number into the Power tab's boxes. Run simulation then shows each hypothesis's power there, on the same simulated trials.
- **Check it in R** gives R code that works out the power at that number and with one patient fewer. With the Bonferroni test it also gives gMCP's own search, which needs Java.
- The SAP text in the Export tab gains a **Sample size** paragraph.
- If you change the graph, the test, a correlation, the success rule, the number of simulations or an input in the section, a notice asks you to search again. The R code and the SAP paragraph are hidden until you search again.
- The inputs are not saved with the graph or in its link.

**If the graph uses ε:** with the Bonferroni test, a warning may show under the result. See "Variables and ε Edges" for when it matters.

- It gives the number of patients with a smaller ε, and the value to set. Set that value and search again.
- Sometimes it names no value, since 1e-30 is not small enough either. The second number is then the one for families tested in sequence. The warning may also say that the target is not reached.
- The first number shows at once, and the second takes a little longer. Press **Stop** to keep the first number only.

The search uses z tests, so with small groups analysed with t tests a few more patients are needed. With a closed test (any Test type except Bonferroni), it works for up to 10 hypotheses. It takes longer with more hypotheses and more simulations.

## Optimise with multigrain

The Optimise tab lets the multigrain R package choose the weights and transitions that give the most value from the trial. The search runs in R; the tab writes the script and reads the result back. The tab is hidden while Plain language is ticked.

1. **Power and correlation.** The same boxes as the Power tab; edit them in either tab.
2. **Gain function.** Say what each set of rejected hypotheses is worth, in one of three ways:
   - *Quick rules:* any of the ticked hypotheses, all of them, or average power. The ticks are shared with "Define success" in the Power tab.
   - *Build from values:* tick the hypotheses that make up regulatory success (all or any of them) and give each other hypothesis a score from 0 to 100. Then answer the anchor question ("If regulatory success alone is worth 100, what is it worth together with every other claim?"). The tab works out the gain function.
   - *Write your own:* type it in multigrain's form, where `r1`, `r2`, ... mean "H1 rejected", "H2 rejected", ... with numbers, `+ - * /`, `&&` (and), `||` (or) and brackets; for example `(r1 && r2) * (0.7 + 0.3*r3)`. The buttons insert the hypotheses and operators. Anything multigrain cannot read gets a message with the place marked.
   Below them: the gain function, a reading in words, and a table of the gain for every set of rejections (up to 8 hypotheses) so you can check it means what you intended. A gain must never be negative.
3. **Fixed and free parts.** multigrain changes every weight and transition unless it is locked. "Lock cells in the Matrix tab" shows a padlock beside each weight and transition there; a closed lock keeps the current value. "Only optimise transitions that already exist" fixes the missing ones at 0. The tab lists what is free, locked and fixed, and flags anything multigrain would refuse (for example a fixed row that does not add up to 1, or a row with exactly one free transition) with one-click fixes.
4. **Expected gain of this graph.** "Estimate expected gain" simulates the current graph and shows the mean gain with its standard error. The Power tab shows the same number with its results once a gain function exists.
5. **Write the R script.** Choose the number of simulated trials, the threads, whether to run the global search first, whether to start from the graph on the canvas, and the file name the script will write. Copy or download the script, then run the whole of it in R with multigrain installed (`install.packages("multigrain")`; no Java needed). It prints the optimised graph and saves it as a file. The script contains the gain function, so if the gain function is confidential, share only the saved graph.
6. **Open the result.** Export tab, "Open a saved graph", and choose or paste the file the script wrote. The optimised graph appears on the canvas and the Optimise tab opens with a note. The note gives multigrain's expected gain on its own sample, a fresh estimate here with its standard error, and the difference (flagged when it is larger than simulation error allows). It also gives multigrain's power by hypothesis and where the solution came from. The starting graph is kept in the Compare tab as "Starting graph (multigrain)"; "Compare with the starting graph" shows the two side by side. Weights and transitions that multigrain set to 0.001 are shown as ε; hover over an ε label for the number. Dismiss hides the note.

**Keeping the gain function private.** The gain function arrives with the result file. By default a graph you then save, share as a link or describe in the SAP text carries the graph alone; the SAP text says the graph was chosen by gain-function optimisation without giving the gain function. Tick "Include the gain function and multigrain's result" (in the Export tab's file, link and SAP views, or in the note) to include it. If you edit the graph after opening it, the SAP text says the graph was derived from the optimised one and asks you to state what changed.

## Compare Two Graphs

The Compare tab puts the graph on the canvas (A) next to a second graph (B) and shows what differs.

- **Keep a copy:** type a name and press "Keep a copy of A". Kept graphs are listed with Load as A (which puts the copy on the canvas; undo brings the previous graph back) and Remove. They are remembered in this browser.
- **Choose B:** a kept graph, any template, or a pasted share link, share code or saved file. The usual workflow is to keep a copy, change the graph, then compare the two.
- **Pictures and structure:** both graphs are drawn side by side. "Weights and transitions" lists each hypothesis's weight in A and B and every transition that differs, and says whether each graph is alpha-exhaustive. Hypotheses are matched by label; switch to "by position" when the labels differ but the order is the same.
- **Same p-values:** with p-values entered in the Test tab, "Test both" runs the test chosen in the Test tab on both graphs and shows the adjusted p-values and rejections side by side.
- **Power on the same trials:** "Simulate both" runs the Power tab's settings on both graphs using the same simulated trials, so the difference B − A comes with a small standard error. Differences larger than twice their standard error are highlighted. Copy table gives the numbers as text.

When the graph or a setting changes after a comparison, a notice asks you to run it again.

## Import

- **R code or plain numbers:** More menu, "Import from R or a matrix". Paste a weight vector such as `c(1/2, 1/2, 0, 0)` and a matrix such as `matrix(c(...), nrow = 4, byrow = TRUE)`, or plain numbers with one matrix row per line. Names are optional; long names get more space between the hypotheses. A name in quotes may hold brackets, commas, `#` and quotes written as `\"`, as in R, for example `c("OS, ITT population", "Dose \"high\"")`. In R code, a `#` outside quotes starts a comment, which runs to the end of the line. The Names box keeps line breaks, so R code pasted over several lines reads as it does in R. A line break inside a name in quotes becomes a space, in the Names box and in named weights. Code after a closing bracket, such as `c(1, 0)/2`, is not worked out: the import stops and names the code it could not read. Write the values out in full, such as `c(1/2, 0)`. The same holds in the Test tab's box for pasting p-values and in "Entangled graph from gMCP code". A comma, a `;`, a comment or a right assignment such as `-> w`, `-> "w"` or `-> w -> v` after the bracket is fine, and so is a new line of code such as `names(w) <- c(...)`. A right assignment to part of something, such as `-> names(w)`, `-> w[1:2]` or `-> x$w`, is not read. In front of the code, `w <- `, `w <<- `, `w = `, `"w" <- ` and `` `w` <- `` are all fine, so a line from graphicalMCP such as `hypotheses = c(0.5, 0.5),` pastes in as it is. Plain named weights without `c()` can go one per line, such as `H1 = 1/2` on one line and `H2 = 1/2` on the next, or with `;` between them. A name in quotes may run over two lines there too.
- **From multigrain:** the easiest way is the Optimise tab, whose script writes the file itself. By hand: in R, run `source("multigrain-to-sketchpad.R")` and then `sketchpad_json(g, names = ..., labels = ..., groups = ..., file = "graph.json")`, where `g` is a `graph_optimise()` result. Add `inputs = list(power_nominal = ..., corr_matrix = ..., nsim = ...)` and `start = list(hyp_weight = ..., trans_matrix = ...)` to carry the inputs and the starting graph. Open the file in the Sketchpad under Export, "Open a saved graph". Labels become descriptions and groups get matching colours.
- **Saved files and share links:** the same "Open a saved graph" box takes a JSON file saved by the Sketchpad, a share link, or a share code.

## Export

Every export is in the Export tab. Pictures and TikZ show the graph as it is on the canvas, including any test progress; the R code describes the initial graph.

- **File name:** the box at the top of the Export tab names the downloads in that tab and the Download button. It is filled in from the title, for example `two-doses-two-endpoints`, or reads `multiplicity-graph` when there is no title. Type your own name to keep it, or clear the box to follow the title again. Opening another graph or a template goes back to the title. Each file keeps its ending, such as `-steps.tex` for the beamer frames, `-all-steps` for the steps picture or `-gMCP.R` for gMCP.
- **Download button:** press **Download** next to Fit to save the PNG picture in one press. On a phone held upright it is next to More at the top. The More menu has it too, as "Download a picture (PNG)". It saves the same file, with the same name, as the Export tab.
- **Picture:** PNG at twice screen resolution, or **Vector picture (SVG)** under "For documents and slides" (untick Plain language to see it). Both have a white background and include group bands and colours. For an entangled graph, **Graphs side by side (PNG)** draws each component graph on its own (see Entangled Graphs).
- **Steps side by side:** **Steps side by side (PNG)** draws the graph at the start and after each rejection, as small pictures side by side, up to three in a row, with a caption under each. The caption gives the p-value and the level it was compared with, or plain words with Plain language ticked and the Bonferroni test. It follows the steps you took in Test mode, or else the automatic run on the p-values. In What if, it shows the hypotheses you rejected by hand. To get the same in the SVG and TikZ exports, tick **Draw the steps side by side in the SVG and TikZ exports**. The button is there with the Bonferroni test, and with a closed test in What if (Bonferroni graph). It is not there for an entangled graph.
- **Green rejections:** with Plain language off, tick **Draw rejected hypotheses in green, with a tick, on the drawing and in the pictures** to draw every rejected hypothesis as a claimed question is drawn in the clinician view. This covers the drawing and the PNG, SVG, TikZ and beamer exports, with any test. Your browser remembers the setting.
- **Title on the pictures:** a graph with a title has it above the graph in the PNG, SVG and TikZ pictures. To leave it out, untick **Put the title on the pictures (PNG, SVG and TikZ)** in the Export tab. The drawing and the beamer frames keep it.
- **LaTeX (TikZ):** the same positions and curves as the canvas, with the `\usetikzlibrary` line it needs in a comment at the top. Greek letters in hypothesis labels, group names and symbolic weights are written as LaTeX symbols. A backslash and the characters <, > and | in labels, group names and the beamer captions are written as LaTeX text commands, so pdflatex prints them as typed. With boxes, each box in TikZ grows to fit its text. With descriptions shown, a group's band grows to fit them in TikZ; the line at the top then includes `fit`, so add it to your own `\usetikzlibrary` line. With **Keep circles round** and descriptions, the places are spread out a little, so no description hides a weight. If a label, description or title holds characters pdflatex cannot print (such as Cyrillic, Chinese, Japanese or Korean letters, ★, ∞ or emoji), comment lines at the top name them and say what to use: XeLaTeX or LuaLaTeX with `fontspec` and a font that has them, `\usepackage[T1]{fontenc}` for letters such as ą and ę, or words in place of emoji. The beamer frame has the same lines. A ✓ in a label, description or title is written as `\checkmark`, so the first line then also names `\usepackage{amssymb}`; beamer loads it already.
- **Beamer, step by step:** one frame with one overlay per rejection, following the steps you took in Test mode (or the automatic run on the p-values). Each overlay shows the levels and a caption. The last caption says "Final result" only once the test has finished; part way through a step-through, or in What if, it lists the hypotheses still open. With a closed test (any Test type except Bonferroni), press Run test in the Test tab first: until then the frame shows only the initial graph. In each step, a rejected hypothesis is greyed (or green, with the green tick above), with the weight it was rejected at. A frame that would not fit the slide, on 4:3 or 16:9, is scaled down to fit it. The frame title is the graph's title, if it has one. A long title that takes two or three lines on the slide is allowed for. It works with the Metropolis theme.
- **R:** `graph_create()` for graphicalMCP, with `graph_test_shortcut()` when every p-value is entered; `matrix2graph()` for gMCP. For an entangled graph, see the Entangled Graphs section. With the Bonferroni test and an estimate and SE for every hypothesis in the Test tab, the code also gives the simultaneous confidence bounds, ending with the Sketchpad's own bounds as a comment to compare with. The R code for a sample size is in the Power tab (see Sample Size).
- **SAP / protocol text:** a multiplicity section in the usual SAP order: hypotheses, error rate and procedure, initial allocation, propagation, conclusions, interim analyses and reporting, plus technical details for the Simes and parametric tests. Below it are tables of the hypotheses and initial levels, the transition weights and, for the parametric test, the correlations, then a reference list. For the Bonferroni test with one-sided p-values, the reporting paragraph also offers simultaneous confidence intervals that agree with the test. After a search in the Power tab's Sample size section, a **Sample size** paragraph comes before the conclusions, with the result and the assumptions behind it. Fill in the [square-bracket placeholders] (for example the success criterion and the software), number the tables to match your document, and export the graph as a PNG or SVG for the figure. Copy tables pastes into Word as a table, and into Pages as text separated by tabs.
- **Share link:** the whole graph is encoded in the link, so nothing is uploaded.
- **Save as a file:** JSON that keeps weights, positions, colours, p-values, alpha and the Test tab's interval inputs.
- **How to cite:** the citation of the Sketchpad and its BibTeX entry, a sentence for a paper with its references, and buttons for the files to keep with the paper. See Cite a Graph in a Paper.
- **Version in the files:** the TikZ code and the beamer frame end with a comment line naming the Sketchpad and its version. The SVG and PNG pictures hold the same in their metadata, which is not drawn.

For a graph opened from a multigrain result, the file, link and SAP views have a tick box that sets whether the gain function and multigrain's numbers go with the graph (see Optimise with multigrain).

Every export can be downloaded or copied.

## Cite a Graph in a Paper

1. In the Export tab, press **How to cite**. It works with Plain language ticked or unticked.
2. Copy the citation, or the BibTeX entry, into your reference list.
3. Copy the sentence into the methods section or the figure caption, and edit it. Put in the figure number. The sentence names the method papers for the test you chose, and its references are listed under it.
4. Put the graph in the supplementary material. **Save as a file** gives a file anyone can open in the Sketchpad. With Plain language unticked, **R code for graphicalMCP** rebuilds the graph in R. A share link is too long to print, so use it only as a hyperlink.
5. To open a graph in the version used for a paper, open the DOI (doi:10.5281/zenodo.25021294), choose that version, download it and open its `index.html`. Versions from 1.4.37 on are there.
6. To give the graph itself a DOI, upload its saved file to a repository such as Zenodo or OSF.

## On a Phone or Tablet

- **Add and connect:** double-tap empty space to add a hypothesis. Tap a hypothesis to select it, then drag its blue dot onto another one, or tap the dot and then the target. A tap close to the dot is enough.
- **Test:** in Test mode, tap a hypothesis to reject it (or claim it, with Plain language ticked).
- **Zoom:** pinch the drawing, or use +, − and Fit.
- **Scroll the page:** a finger on empty drawing scrolls the page. To move the graph, drag it with two fingers. A finger on a hypothesis still moves the hypothesis. On a tablet held sideways, and in presentation mode, one finger moves the graph too.
- **Present:** the caption sits above the Next, Back, Reset and Exit buttons, and the graph is fitted above them. It works upright and sideways. Turning the phone fits the graph again, even if you have moved it. Pinch to zoom in on part of the graph.
- **More menu:** if it is taller than the screen, scroll inside it.
- **Download a picture:** on a phone held upright the Download button is next to More at the top. After you tap it, a message says where to find the picture.
- **Downloads:** files go to Downloads (on an iPhone or iPad, the Files app). A note under the button says so. If nothing was saved, press Copy, or touch and hold the picture to save it. A browser inside a mail or chat app may not save files at all; open the page in Safari or Chrome instead.
- **Help:** the hint and the Help dialog speak of taps on a touch screen.

## Keyboard Shortcuts

| Key | Design mode | Test mode |
| --- | --- | --- |
| Tab (first press) | Skip to the drawing | Skip to the drawing |
| Delete or Backspace | Remove the selected hypothesis or arrow |  |
| Ctrl+Z, Ctrl+Y | Undo, redo | Step back, redo step |
| Esc | Cancel a connection, deselect, close a menu | Leave presentation mode |
| Tab, then arrow keys | Move between hypotheses and nudge the focused one (Shift for small steps) | Move between hypotheses |
| Enter or Space | Select the focused hypothesis | Reject it, if it can be rejected |
| Right arrow, Space |  | Next rejection (presentation mode) |
| Left arrow |  | Step back (presentation mode) |
| R |  | Reset (presentation mode) |
| ? | Help | Help |
| Scroll, drag empty space | Zoom, pan | Zoom, pan |

On a Mac, use Cmd in place of Ctrl.
