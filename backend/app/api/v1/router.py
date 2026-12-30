"""Modular v1 API router aggregating all Phase 2 endpoint modules."""

from fastapi import APIRouter

from app.api.v1 import (
    admin,
    auth,
    bookings,
    businesses,
    health,
    payments,
    public,
    reviews,
    services,
    storage,
    tourists,
    trip_planner,
    users,
    webhooks,
)

api_v1_router = APIRouter()
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(users.router)
api_v1_router.include_router(tourists.router)
api_v1_router.include_router(businesses.router)
api_v1_router.include_router(services.router)
api_v1_router.include_router(bookings.router)
api_v1_router.include_router(payments.router)
api_v1_router.include_router(reviews.router)
api_v1_router.include_router(trip_planner.router)
api_v1_router.include_router(admin.router)
api_v1_router.include_router(storage.router)
api_v1_router.include_router(public.router)
api_v1_router.include_router(webhooks.router)
