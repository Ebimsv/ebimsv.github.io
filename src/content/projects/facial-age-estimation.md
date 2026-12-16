---
id: facial-age-estimation
slug: facial-age-estimation
title: Facial Age Estimation
description: A PyTorch pipeline for estimating age from face images and evaluating prediction errors across groups.
category: Computer vision
status: public-repository
problem: Train and assess an age-estimation model while keeping data splits, model settings, and evaluation visible.
contribution: Developed the public PyTorch project and its workflow for data preparation, model training, evaluation, and export.
technologies: [Python, PyTorch, Gradio, ONNX]
featured: true
caseStudy: true
order: 20
links:
  - label: Facial Age Estimation repository
    href: https://github.com/Ebimsv/Facial_Age_estimation_PyTorch
  - label: Dataset split and evaluation protocol
    href: https://github.com/Ebimsv/Facial_Age_estimation_PyTorch/blob/main/docs/DATA_PROTOCOL.md
---

## Problem

Estimating age from a face is a prediction problem with substantial variation across ages and across the people represented in a dataset. This project separates the stages of data preparation, model training, and evaluation so the experimental conditions can be inspected.

## Technical approach

The pipeline prepares image splits and trains configurable PyTorch backbones. The prediction head represents age as a distribution. The repository documents age error by group, a local Gradio demo for inspecting the prediction distribution, and model export to TorchScript or ONNX.

## Evaluation and limitations

The public documentation uses mean absolute error to evaluate age predictions. It records duplicate images across historical split boundaries and describes a replacement protocol for new experiments. The historical validation row belongs to the earlier split. Use fresh, deduplicated splits and a consistent test protocol for backbone comparisons.

Interpret results in the context of the dataset and its age distribution. The repository tracks performance across groups to help identify where aggregate error obscures differences.
