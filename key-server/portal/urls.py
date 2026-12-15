from django.urls import path
from . import views

urlpatterns = [
    path("", views.dashboard),
    path("login/", views.sign_in),
    path("logout/", views.sign_out),
    path("setup/<slug:name>/", views.setup),
    path("password/", views.password),
    path("result/<slug:token>/", views.result),
    path("keys/issue/", views.create_key),
    path("keys/<int:pk>/", views.manage_key),
    path("accounts/", views.accounts),
    path("activity/", views.activity),
    path("api/v1/activate/", views.validate, {"activate": True}),
    path("api/v1/verify/", views.validate, {"activate": False}),
    path("api/v1/public-key/", views.public_key),
    path("ready/", views.ready),
]
