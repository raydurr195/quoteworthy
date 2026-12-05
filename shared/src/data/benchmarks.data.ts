/* Seed benchmark data: typical hourly rates (minor units) by trade x region and typical hours/totals by job type. Indicative only. */
export const BENCHMARK_DATA = {
  "hourlyRates": {
    "general_handyman": {
      "UK": {
        "low": 3000,
        "typical": 4500,
        "high": 6500
      },
      "IE": {
        "low": 3500,
        "typical": 5000,
        "high": 7000
      },
      "US": {
        "low": 5000,
        "typical": 7500,
        "high": 11000
      },
      "CA": {
        "low": 5000,
        "typical": 7000,
        "high": 10000
      },
      "AU": {
        "low": 6000,
        "typical": 8500,
        "high": 12000
      },
      "NZ": {
        "low": 5500,
        "typical": 7500,
        "high": 10500
      }
    },
    "plumber": {
      "UK": {
        "low": 4500,
        "typical": 6500,
        "high": 9000
      },
      "IE": {
        "low": 5000,
        "typical": 7000,
        "high": 9500
      },
      "US": {
        "low": 7500,
        "typical": 11000,
        "high": 15000
      },
      "CA": {
        "low": 7500,
        "typical": 10000,
        "high": 14000
      },
      "AU": {
        "low": 9000,
        "typical": 12000,
        "high": 16000
      },
      "NZ": {
        "low": 8000,
        "typical": 10500,
        "high": 14000
      }
    },
    "electrician": {
      "UK": {
        "low": 4500,
        "typical": 6000,
        "high": 8500
      },
      "IE": {
        "low": 5000,
        "typical": 6500,
        "high": 9000
      },
      "US": {
        "low": 7000,
        "typical": 10000,
        "high": 14000
      },
      "CA": {
        "low": 7000,
        "typical": 9500,
        "high": 13000
      },
      "AU": {
        "low": 9000,
        "typical": 11500,
        "high": 15000
      },
      "NZ": {
        "low": 7500,
        "typical": 10000,
        "high": 13500
      }
    },
    "carpenter": {
      "UK": {
        "low": 3500,
        "typical": 5000,
        "high": 7000
      },
      "IE": {
        "low": 4000,
        "typical": 5500,
        "high": 7500
      },
      "US": {
        "low": 5500,
        "typical": 8000,
        "high": 12000
      },
      "CA": {
        "low": 5500,
        "typical": 7500,
        "high": 11000
      },
      "AU": {
        "low": 7000,
        "typical": 9500,
        "high": 13000
      },
      "NZ": {
        "low": 6000,
        "typical": 8500,
        "high": 11500
      }
    },
    "painter_decorator": {
      "UK": {
        "low": 2500,
        "typical": 3500,
        "high": 5000
      },
      "IE": {
        "low": 3000,
        "typical": 4000,
        "high": 5500
      },
      "US": {
        "low": 4000,
        "typical": 6000,
        "high": 9000
      },
      "CA": {
        "low": 4000,
        "typical": 5500,
        "high": 8500
      },
      "AU": {
        "low": 5000,
        "typical": 7000,
        "high": 10000
      },
      "NZ": {
        "low": 4500,
        "typical": 6500,
        "high": 9000
      }
    },
    "tiler": {
      "UK": {
        "low": 3500,
        "typical": 5000,
        "high": 7000
      },
      "IE": {
        "low": 4000,
        "typical": 5500,
        "high": 7500
      },
      "US": {
        "low": 5500,
        "typical": 8000,
        "high": 12000
      },
      "CA": {
        "low": 5500,
        "typical": 7500,
        "high": 11000
      },
      "AU": {
        "low": 7000,
        "typical": 9500,
        "high": 13000
      },
      "NZ": {
        "low": 6000,
        "typical": 8500,
        "high": 11500
      }
    }
  },
  "jobTypes": {
    "bathroom_vanity_replace": {
      "typicalHours": {
        "low": 3,
        "high": 6
      },
      "typicalTotal": {
        "UK": {
          "low": 35000,
          "high": 90000
        },
        "IE": {
          "low": 38500,
          "high": 99000
        },
        "US": {
          "low": 56000,
          "high": 144000
        },
        "CA": {
          "low": 54000,
          "high": 139500
        },
        "AU": {
          "low": 66500,
          "high": 171000
        },
        "NZ": {
          "low": 59500,
          "high": 153000
        }
      }
    },
    "tap_replace": {
      "typicalHours": {
        "low": 1,
        "high": 2
      },
      "typicalTotal": {
        "UK": {
          "low": 12000,
          "high": 30000
        },
        "IE": {
          "low": 13000,
          "high": 33000
        },
        "US": {
          "low": 19000,
          "high": 48000
        },
        "CA": {
          "low": 18500,
          "high": 46500
        },
        "AU": {
          "low": 23000,
          "high": 57000
        },
        "NZ": {
          "low": 20500,
          "high": 51000
        }
      }
    },
    "toilet_replace": {
      "typicalHours": {
        "low": 2,
        "high": 4
      },
      "typicalTotal": {
        "UK": {
          "low": 25000,
          "high": 55000
        },
        "IE": {
          "low": 27500,
          "high": 60500
        },
        "US": {
          "low": 40000,
          "high": 88000
        },
        "CA": {
          "low": 39000,
          "high": 85000
        },
        "AU": {
          "low": 47500,
          "high": 104500
        },
        "NZ": {
          "low": 42500,
          "high": 93500
        }
      }
    },
    "shower_screen_install": {
      "typicalHours": {
        "low": 3,
        "high": 5
      },
      "typicalTotal": {
        "UK": {
          "low": 40000,
          "high": 90000
        },
        "IE": {
          "low": 44000,
          "high": 99000
        },
        "US": {
          "low": 64000,
          "high": 144000
        },
        "CA": {
          "low": 62000,
          "high": 139500
        },
        "AU": {
          "low": 76000,
          "high": 171000
        },
        "NZ": {
          "low": 68000,
          "high": 153000
        }
      }
    },
    "kitchen_sink_replace": {
      "typicalHours": {
        "low": 3,
        "high": 5
      },
      "typicalTotal": {
        "UK": {
          "low": 30000,
          "high": 70000
        },
        "IE": {
          "low": 33000,
          "high": 77000
        },
        "US": {
          "low": 48000,
          "high": 112000
        },
        "CA": {
          "low": 46500,
          "high": 108500
        },
        "AU": {
          "low": 57000,
          "high": 133000
        },
        "NZ": {
          "low": 51000,
          "high": 119000
        }
      }
    },
    "interior_door_hang": {
      "typicalHours": {
        "low": 2,
        "high": 4
      },
      "typicalTotal": {
        "UK": {
          "low": 15000,
          "high": 40000
        },
        "IE": {
          "low": 16500,
          "high": 44000
        },
        "US": {
          "low": 24000,
          "high": 64000
        },
        "CA": {
          "low": 23000,
          "high": 62000
        },
        "AU": {
          "low": 28500,
          "high": 76000
        },
        "NZ": {
          "low": 25500,
          "high": 68000
        }
      }
    },
    "external_door_replace": {
      "typicalHours": {
        "low": 4,
        "high": 8
      },
      "typicalTotal": {
        "UK": {
          "low": 60000,
          "high": 180000
        },
        "IE": {
          "low": 66000,
          "high": 198000
        },
        "US": {
          "low": 96000,
          "high": 288000
        },
        "CA": {
          "low": 93000,
          "high": 279000
        },
        "AU": {
          "low": 114000,
          "high": 342000
        },
        "NZ": {
          "low": 102000,
          "high": 306000
        }
      }
    },
    "room_paint": {
      "typicalHours": {
        "low": 8,
        "high": 16
      },
      "typicalTotal": {
        "UK": {
          "low": 35000,
          "high": 80000
        },
        "IE": {
          "low": 38500,
          "high": 88000
        },
        "US": {
          "low": 56000,
          "high": 128000
        },
        "CA": {
          "low": 54000,
          "high": 124000
        },
        "AU": {
          "low": 66500,
          "high": 152000
        },
        "NZ": {
          "low": 59500,
          "high": 136000
        }
      }
    },
    "ceiling_paint": {
      "typicalHours": {
        "low": 3,
        "high": 6
      },
      "typicalTotal": {
        "UK": {
          "low": 12000,
          "high": 30000
        },
        "IE": {
          "low": 13000,
          "high": 33000
        },
        "US": {
          "low": 19000,
          "high": 48000
        },
        "CA": {
          "low": 18500,
          "high": 46500
        },
        "AU": {
          "low": 23000,
          "high": 57000
        },
        "NZ": {
          "low": 20500,
          "high": 51000
        }
      }
    },
    "shelf_install": {
      "typicalHours": {
        "low": 1,
        "high": 3
      },
      "typicalTotal": {
        "UK": {
          "low": 8000,
          "high": 25000
        },
        "IE": {
          "low": 9000,
          "high": 27500
        },
        "US": {
          "low": 13000,
          "high": 40000
        },
        "CA": {
          "low": 12500,
          "high": 39000
        },
        "AU": {
          "low": 15000,
          "high": 47500
        },
        "NZ": {
          "low": 13500,
          "high": 42500
        }
      }
    },
    "tv_mount": {
      "typicalHours": {
        "low": 1,
        "high": 2
      },
      "typicalTotal": {
        "UK": {
          "low": 8000,
          "high": 20000
        },
        "IE": {
          "low": 9000,
          "high": 22000
        },
        "US": {
          "low": 13000,
          "high": 32000
        },
        "CA": {
          "low": 12500,
          "high": 31000
        },
        "AU": {
          "low": 15000,
          "high": 38000
        },
        "NZ": {
          "low": 13500,
          "high": 34000
        }
      }
    },
    "fence_panel_replace": {
      "typicalHours": {
        "low": 2,
        "high": 6
      },
      "typicalTotal": {
        "UK": {
          "low": 20000,
          "high": 70000
        },
        "IE": {
          "low": 22000,
          "high": 77000
        },
        "US": {
          "low": 32000,
          "high": 112000
        },
        "CA": {
          "low": 31000,
          "high": 108500
        },
        "AU": {
          "low": 38000,
          "high": 133000
        },
        "NZ": {
          "low": 34000,
          "high": 119000
        }
      }
    },
    "light_fitting_replace": {
      "typicalHours": {
        "low": 1,
        "high": 2
      },
      "typicalTotal": {
        "UK": {
          "low": 8000,
          "high": 25000
        },
        "IE": {
          "low": 9000,
          "high": 27500
        },
        "US": {
          "low": 13000,
          "high": 40000
        },
        "CA": {
          "low": 12500,
          "high": 39000
        },
        "AU": {
          "low": 15000,
          "high": 47500
        },
        "NZ": {
          "low": 13500,
          "high": 42500
        }
      }
    },
    "socket_add": {
      "typicalHours": {
        "low": 2,
        "high": 3
      },
      "typicalTotal": {
        "UK": {
          "low": 12000,
          "high": 25000
        },
        "IE": {
          "low": 13000,
          "high": 27500
        },
        "US": {
          "low": 19000,
          "high": 40000
        },
        "CA": {
          "low": 18500,
          "high": 39000
        },
        "AU": {
          "low": 23000,
          "high": 47500
        },
        "NZ": {
          "low": 20500,
          "high": 42500
        }
      }
    },
    "laminate_floor_room": {
      "typicalHours": {
        "low": 6,
        "high": 12
      },
      "typicalTotal": {
        "UK": {
          "low": 45000,
          "high": 120000
        },
        "IE": {
          "low": 49500,
          "high": 132000
        },
        "US": {
          "low": 72000,
          "high": 192000
        },
        "CA": {
          "low": 70000,
          "high": 186000
        },
        "AU": {
          "low": 85500,
          "high": 228000
        },
        "NZ": {
          "low": 76500,
          "high": 204000
        }
      }
    },
    "tile_splashback": {
      "typicalHours": {
        "low": 4,
        "high": 8
      },
      "typicalTotal": {
        "UK": {
          "low": 25000,
          "high": 60000
        },
        "IE": {
          "low": 27500,
          "high": 66000
        },
        "US": {
          "low": 40000,
          "high": 96000
        },
        "CA": {
          "low": 39000,
          "high": 93000
        },
        "AU": {
          "low": 47500,
          "high": 114000
        },
        "NZ": {
          "low": 42500,
          "high": 102000
        }
      }
    },
    "bathroom_retile": {
      "typicalHours": {
        "low": 16,
        "high": 40
      },
      "typicalTotal": {
        "UK": {
          "low": 150000,
          "high": 450000
        },
        "IE": {
          "low": 165000,
          "high": 495000
        },
        "US": {
          "low": 240000,
          "high": 720000
        },
        "CA": {
          "low": 232500,
          "high": 697500
        },
        "AU": {
          "low": 285000,
          "high": 855000
        },
        "NZ": {
          "low": 255000,
          "high": 765000
        }
      }
    },
    "gutter_repair": {
      "typicalHours": {
        "low": 2,
        "high": 4
      },
      "typicalTotal": {
        "UK": {
          "low": 10000,
          "high": 30000
        },
        "IE": {
          "low": 11000,
          "high": 33000
        },
        "US": {
          "low": 16000,
          "high": 48000
        },
        "CA": {
          "low": 15500,
          "high": 46500
        },
        "AU": {
          "low": 19000,
          "high": 57000
        },
        "NZ": {
          "low": 17000,
          "high": 51000
        }
      }
    },
    "skirting_replace": {
      "typicalHours": {
        "low": 4,
        "high": 8
      },
      "typicalTotal": {
        "UK": {
          "low": 20000,
          "high": 50000
        },
        "IE": {
          "low": 22000,
          "high": 55000
        },
        "US": {
          "low": 32000,
          "high": 80000
        },
        "CA": {
          "low": 31000,
          "high": 77500
        },
        "AU": {
          "low": 38000,
          "high": 95000
        },
        "NZ": {
          "low": 34000,
          "high": 85000
        }
      }
    }
  }
} as const;
