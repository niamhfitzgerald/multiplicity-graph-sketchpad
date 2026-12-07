# Cross-check of the 1.4.35 self-tests (literature check of 4 December 2026) against graphicalMCP
# --------------------------------------------------------------------------
# Each value checked by the Sketchpad's self-tests is written beside the call; the
# script stops at the first mismatch.
#
# Papers: Xi and Brockmann (2026), Biometrical Journal 68(6):e70205, Fig. 1 (p. 3),
# Table 1 (p. 4), Tables 3 and 4 (pp. 6-7); Huque, Alosh and Bhore (2011), Fig. 3
# (pp. 620-621); Bretz, Maurer and Maca (2014), Figs. 14.3, 14.5, 14.10, 14.11 and 14.13
# (pp. 358-379); Cavender et al. (2027), Fig. 2 (p. 5); Maher et al. (2026), online
# supplemental figure 1b; Dmitrienko and Paux (2017), Fig. 2.12 and T2 (p. 128) and
# Fig. 2.13 (p. 130).
#
# Uses only graph_create, graph_test_shortcut, graph_test_closure and graph_update, with the fields
# $outputs$rejected, $outputs$adjusted_p, $updated_graph$hypotheses and
# $updated_graph$transitions, as the other
# R/validate-*.R scripts do. The one new argument use: test_corr has NA for the
# Bonferroni group, as the graphicalMCP help for graph_test_closure describes. If
# graphicalMCP refuses it, the script stops there; please tell Claude the message.
# Run on 5 and 6 December 2026 with R 4.3.3 and graphicalMCP 0.3.0.9000 (installed from GitHub,
# openpharma/graphicalMCP): every check passed.

library(graphicalMCP)
set.seed(2009)
ok <- function(cond, what) { if (!isTRUE(cond)) stop("Mismatch: ", what); cat("OK:", what, "\n") }
rej <- function(r) paste(names(r)[r], collapse = ",")
close_to <- function(a, b, tol) isTRUE(all(abs(unname(a) - b) <= tol))

## Xi and Brockmann (2026), Fig. 1, p. 3: three doses (H1-H3 primary; H4/H5, H6/H7,
## H8/H9 first and second secondary for each dose), epsilon = 1/1000 as in the Sketchpad
eps <- 1 / 1000
w <- c(0.2, 0.4, 0.4, 0, 0, 0, 0, 0, 0)
G <- matrix(0, 9, 9)
G[1, 2] <- 0.45; G[1, 3] <- 0.25; G[1, 4] <- 0.27; G[1, 5] <- 0.03
G[2, 1] <- 0.07; G[2, 3] <- 0.63; G[2, 6] <- 0.27; G[2, 7] <- 0.03
G[3, 1] <- 0.07; G[3, 2] <- 0.13; G[3, 8] <- 0.72; G[3, 9] <- 0.08
G[4, 5] <- 1; G[5, 4] <- 1 - eps; G[5, 2] <- eps
G[6, 7] <- 1; G[7, 6] <- 1 - eps; G[7, 3] <- eps
G[8, 9] <- 1 - eps; G[9, 8] <- 1; G[8, 2] <- eps
xb1 <- graph_create(w, G, paste0("H", 1:9))
del <- function(k) { d <- rep(FALSE, 9); d[k] <- TRUE; d }

## Table 1, p. 4: weights to 3 decimals
ok(close_to(graph_update(xb1, delete = del(2))$updated_graph$hypotheses, c(0.228, 0, 0.652, 0, 0, 0.108, 0.012, 0, 0), 5e-4), "Table 1, without H2")
ok(close_to(graph_update(xb1, delete = del(c(2, 6)))$updated_graph$hypotheses, c(0.228, 0, 0.652, 0, 0, 0, 0.12, 0, 0), 5e-4), "Table 1, without H2 and H6")
ok(close_to(graph_update(xb1, delete = del(c(2, 6, 7)))$updated_graph$hypotheses, c(0.228, 0, 0.772, 0, 0, 0, 0, 0, 0), 5e-4), "Table 1, without H2, H6 and H7")
ok(close_to(graph_update(xb1, delete = del(c(1, 2)))$updated_graph$hypotheses, c(0, 0, 0.778, 0.064, 0.007, 0.137, 0.015, 0, 0), 5e-4), "Table 1, without H1 and H2")

## Tables 3 and 4, pp. 6-7: parametric test on H1-H3, Bonferroni on H4-H9, one-sided alpha 0.0245
n0 <- 3344; n <- c(2263, 2284, 2170)
R3 <- outer(1:3, 1:3, function(i, j) ifelse(i == j, 1, sqrt(n[i] / (n[i] + n0)) * sqrt(n[j] / (n[j] + n0))))
p <- c(0.01570, 0.010375, 0.15000, 0.00200, 0.00300, 0.00250, 0.01000, 0.06000, 0.03500)
r <- graph_test_closure(xb1, p, alpha = 0.0245, test_groups = list(1:3, 4:9), test_types = c("parametric", "bonferroni"), test_corr = list(R3, NA))
ok(rej(r$outputs$rejected) == "H2,H6", "Tables 3 and 4: H2 and H6 rejected")
# Sketchpad: 0.06489, 0.02405, 0.15, 0.06489, 0.06489, 0.02405, 0.06483, 0.15, 0.15 (exact for a block of three)
ok(close_to(r$outputs$adjusted_p, c(0.06489, 0.02405, 0.15, 0.06489, 0.06489, 0.02405, 0.06483, 0.15, 0.15), 2e-4), "Tables 3 and 4: adjusted p (graphicalMCP integrates by Monte Carlo, tolerance 0.0002)")

## Huque, Alosh and Bhore (2011), Fig. 3(a), p. 620: noninferiority (H1) and superiority (H2) on
## a composite endpoint; noninferiority (H3) and superiority (H4) on death
G <- matrix(0, 4, 4)
G[1, 2] <- 1/2; G[1, 3] <- 1/2; G[2, 3] <- 1; G[3, 2] <- 1/2; G[3, 4] <- 1/2; G[4, 2] <- 1
hab <- graph_create(c(1, 0, 0, 0), G, paste0("H", 1:4))
ok(close_to(graph_update(hab, delete = c(TRUE, FALSE, FALSE, FALSE))$updated_graph$hypotheses, c(0, 1/2, 1/2, 0), 1e-12), "Fig. 3(b), after H1: H2 1/2, H3 1/2, H4 0")
u <- graph_update(hab, delete = c(TRUE, TRUE, FALSE, FALSE))$updated_graph
ok(close_to(u$hypotheses, c(0, 0, 1, 0), 1e-12) && abs(u$transitions[3, 4] - 1) < 1e-12, "Fig. 3(c), after H1 and H2: H3 1, H3 to H4 1")
u <- graph_update(hab, delete = c(TRUE, FALSE, TRUE, FALSE))$updated_graph
ok(close_to(u$hypotheses, c(0, 3/4, 0, 1/4), 1e-12) && abs(u$transitions[2, 4] - 1) < 1e-12 && abs(u$transitions[4, 2] - 1) < 1e-12, "Fig. 3(d), after H1 and H3: H2 3/4, H4 1/4, 1 each way")

## Bretz, Maurer and Maca (2014), Fig. 14.3, pp. 358-359, alpha 0.025
G <- matrix(0, 3, 3); G[1, 2] <- G[1, 3] <- G[2, 1] <- G[2, 3] <- 1/2
g143 <- graph_create(c(1/2, 1/2, 0), G, paste0("H", 1:3))
p <- c(0.015, 0.001, 0.1)
ok(rej(graph_test_shortcut(g143, p, alpha = 0.025)$outputs$rejected) == "H1,H2", "Fig. 14.3: H1 and H2 rejected")
ok(close_to(graph_test_closure(g143, p, alpha = 0.025, test_types = "bonferroni")$outputs$adjusted_p, c(0.02, 0.002, 0.1), 1e-10), "Fig. 14.3: adjusted p 0.02, 0.002, 0.1")

## Diabetes case study: Fig. 14.5 (p. 364) with g12 = g21 = 1/2, matrix p. 368, results p. 369
G <- matrix(0, 4, 4); G[1, 2] <- G[1, 3] <- G[2, 1] <- G[2, 4] <- 1/2; G[3, 2] <- 1; G[4, 1] <- 1
gd <- graph_create(c(1/2, 1/2, 0, 0), G, paste0("H", 1:4))
p <- c(0.1, 0.001, 0.0001, 0.005)
ok(rej(graph_test_shortcut(gd, p, alpha = 0.025)$outputs$rejected) == "H2,H4", "Diabetes: only H2 and H4 rejected")
ok(close_to(graph_test_closure(gd, p, alpha = 0.025, test_types = "bonferroni")$outputs$adjusted_p, c(0.1, 0.002, 0.1, 0.02), 1e-10), "Diabetes: adjusted p 0.1, 0.002, 0.1, 0.02")

## Fallback family, pp. 372-373 (Figs. 14.10 and 14.11), weights 1/3, p = (0.015, 0.001, 0.02)
p <- c(0.015, 0.001, 0.02); w3 <- rep(1/3, 3); e6 <- 1e-6  # graphicalMCP warns below 1e-6
G <- matrix(0, 3, 3); G[1, 2] <- 1; G[2, 3] <- 1
ok(close_to(graph_test_closure(graph_create(w3, G, paste0("H", 1:3)), p, alpha = 0.025, test_types = "bonferroni")$outputs$adjusted_p, c(0.045, 0.003, 0.03), 1e-10), "Fallback: 0.045, 0.003, 0.03")
G[3, 1] <- 1/2; G[3, 2] <- 1/2
ok(close_to(graph_test_closure(graph_create(w3, G, paste0("H", 1:3)), p, alpha = 0.025, test_types = "bonferroni")$outputs$adjusted_p, c(0.03, 0.003, 0.03), 1e-10), "Fig. 14.11(a), gamma 1/2: 0.03, 0.003, 0.03")
G <- matrix(0, 3, 3); G[1, 2] <- 1; G[2, 1] <- 1 - e6; G[2, 3] <- e6; G[3, 1] <- 1
r <- graph_test_closure(graph_create(w3, G, paste0("H", 1:3)), p, alpha = 0.025, test_types = "bonferroni")
ok(close_to(r$outputs$adjusted_p, c(0.0225, 0.003, 0.0225), 1e-5) && all(r$outputs$rejected), "Fig. 14.11(b), epsilon 1e-6: 0.0225, 0.003, 0.0225, all rejected")

## Fig. 14.13, p. 379: parametric, correlation 1 within dose (entered as 0.999999, as in the Sketchpad), 0.5 otherwise
G <- matrix(0, 4, 4); G[1, 3] <- 1; G[2, 4] <- 1; G[3, 2] <- 1; G[4, 1] <- 1
g1413 <- graph_create(c(1/2, 1/2, 0, 0), G, paste0("H", 1:4))
r1 <- 0.999999
R4 <- rbind(c(1, 0.5, r1, 0.5), c(0.5, 1, 0.5, r1), c(r1, 0.5, 1, 0.5), c(0.5, r1, 0.5, 1))
r <- graph_test_closure(g1413, c(0.01, 0.02, 0.005, 0.5), alpha = 0.025, test_groups = list(1:4), test_types = "parametric", test_corr = list(R4))
ok(rej(r$outputs$rejected) == "H1,H2,H3", "Fig. 14.13: H1, H2 and H3 rejected, H4 not")

## Cavender et al. (2027), Fig. 2, p. 5, and Maher et al. (2026), supplemental figure 1b:
## graph_create accepts the two template graphs (it stops on weights or rows above 1)
G <- matrix(0, 8, 8); G[1, 2] <- G[2, 3] <- G[3, 4] <- G[4, 5] <- 1; G[5, 6] <- G[5, 7] <- 1/2
G[6, 7] <- 1; G[7, 6] <- 0.999; G[7, 8] <- 0.001; G[8, 6] <- 1
ok(!inherits(try(graph_create(c(1, rep(0, 7)), G, paste0("H", 1:8)), silent = TRUE), "try-error"), "Cavender et al. (2027), Fig. 2: a valid graph")
G <- matrix(0, 6, 6); G[1, 2] <- 1/4; G[1, 3] <- 3/4; G[2, 3] <- G[2, 4] <- 1/2; G[3, 2] <- G[3, 5] <- 1/2
G[4, 6] <- 1; G[5, 2] <- 1; G[6, 1] <- 1
ok(!inherits(try(graph_create(c(2/3, 1/3, 0, 0, 0, 0), G, c("H1", "H2", "H3", "H4", "H7", "H8")), silent = TRUE), "try-error"), "Maher et al. (2026), supplemental figure 1b: a valid graph")

## Dmitrienko and Paux (2017), Procedure B2: W2 and T2 (p. 128); levels of Fig. 2.13 (p. 130)
b2 <- function(g1, g2) {
  G <- matrix(0, 4, 4); G[1, 2] <- g1; G[1, 3] <- 1 - g1; G[2, 3] <- g2; G[2, 4] <- 1 - g2; G[3, 2] <- 1; G[4, 3] <- 1
  graph_create(c(1, 0, 0, 0), G, paste0("H", 1:4))
}
hyp <- function(g, k) { d <- rep(FALSE, 4); d[k] <- TRUE; graph_update(g, delete = d)$updated_graph$hypotheses }
for (gg in list(c(1/2, 1/2), c(1/4, 1/3))) {
  g1 <- gg[1]; g2 <- gg[2]; g <- b2(g1, g2); lab <- sprintf("B2, g1 = %g, g2 = %g", g1, g2)
  ok(close_to(hyp(g, 1), c(0, g1, 1 - g1, 0), 1e-12), paste(lab, "after H1"))
  ok(close_to(hyp(g, 1:2), c(0, 0, 1 - g1 + g1 * g2, g1 * (1 - g2)), 1e-12), paste(lab, "after H1 and H2"))
  ok(close_to(hyp(g, c(1, 2, 4)), c(0, 0, 1, 0), 1e-12), paste(lab, "after H1, H2 and H4"))
  ok(close_to(hyp(g, c(1, 3)), c(0, 1, 0, 0), 1e-12), paste(lab, "after H1 and H3"))
  ok(close_to(hyp(g, 1:3), c(0, 0, 0, 1), 1e-12), paste(lab, "after H1, H3 and H2"))
}

cat("All checks passed.\n")
