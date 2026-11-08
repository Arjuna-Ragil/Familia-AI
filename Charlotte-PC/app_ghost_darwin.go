//go:build darwin

package main

/*
#cgo CFLAGS: -x objective-c
#cgo LDFLAGS: -framework Cocoa
#import <Cocoa/Cocoa.h>

static void setMacWindowClickThrough(int enable) {
    dispatch_async(dispatch_get_main_queue(), ^{
        NSArray *windows = [[NSApplication sharedApplication] windows];
        for (NSWindow *win in windows) {
            [win setIgnoresMouseEvents:(enable != 0)];
        }
    });
}
*/
import "C"

import (
	"golang.design/x/hotkey"
)

type platformState struct{}

func (a *App) initPlatformWindow() {}

func (a *App) applyPlatformGhostMode(enable bool) {
	if enable {
		C.setMacWindowClickThrough(1)
	} else {
		C.setMacWindowClickThrough(0)
	}
}

func getGhostHotkeyModifiers() []hotkey.Modifier {
	return []hotkey.Modifier{hotkey.ModOption, hotkey.ModCmd}
}

