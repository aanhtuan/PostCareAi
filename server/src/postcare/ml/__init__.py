"""Bộ phân loại chuyển động trên chuỗi điểm mốc (F40; ADR-0011).

Chỉ chạy offline (dataset, train, cv-eval) và trong worker/replay qua `scorer`. Engine không import
module này: engine chỉ nhận `FrameObservation.movement_score`.
"""
