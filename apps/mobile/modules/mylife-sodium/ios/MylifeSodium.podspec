require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'MylifeSodium'
  s.version        = package['version']
  s.summary        = package['description']
  s.description    = package['description']
  s.license        = 'MIT'
  s.author         = 'MyLife'
  s.homepage       = 'https://github.com/senthilkumar979/mylife'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: 'https://github.com/senthilkumar979/mylife.git' }
  s.static_framework = true
  s.source_files   = 'MylifeSodiumModule.swift'
  s.dependency 'ExpoModulesCore'
  s.vendored_frameworks = 'Frameworks/Clibsodium.xcframework'
  s.swift_version = '5.9'
end
