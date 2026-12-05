import RunnerFolderPicker from '../shared/RunnerFolderPicker';

export default function LlamaFolderPicker({
  llamaPath = '',
  llamaDetected = false,
  llamaPathError = '',
  llamaLoading = false,
  onSelectFolder,
  onPathChange,
  onVerifyPath,
  ...engineProps
}) {
  return (
    <RunnerFolderPicker
      label="llama.cpp folder"
      value={llamaPath}
      placeholder="Select llama.cpp folder containing llama-server..."
      detected={llamaDetected}
      detectedLabel="llama-server executable detected & verified"
      pathError={llamaPathError}
      emptyHint="Select an existing llama.cpp folder or click Download Engine above."
      loading={llamaLoading}
      onSelectFolder={onSelectFolder}
      onPathChange={onPathChange}
      onVerifyPath={onVerifyPath}
      {...engineProps}
    />
  );
}
